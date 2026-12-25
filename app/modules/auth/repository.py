"""SQLite persistence for owner credentials, active sessions, and login throttling."""

from __future__ import annotations

from pathlib import Path
from typing import Protocol

from app.core.database import connect
from app.modules.auth.models import Owner

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS owner (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    salt BLOB NOT NULL,
    verifier BLOB NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
    token_hash BLOB PRIMARY KEY,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sign_in_attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    attempted_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_attempts_at ON sign_in_attempts(attempted_at);
"""

MAX_ATTEMPTS_PER_WINDOW = 5
ATTEMPT_WINDOW_SECONDS = 60


class AuthRepository(Protocol):
    def initialize(self) -> None: ...
    def owner(self) -> Owner | None: ...
    def replace_owner(self, owner: Owner) -> None: ...
    def reserve_attempt(self, now: int) -> bool: ...
    def issue(self, owner: Owner, token_hash: bytes, expires_at: int, now: int) -> bool: ...
    def active(self, token_hash: bytes, now: int) -> bool: ...
    def revoke(self, token_hash: bytes) -> None: ...


class SQLiteAuthRepository:
    """Sibling `.auth.db` SQLite repository matching nidhi-wealth's owner auth design."""

    def __init__(self, path: Path) -> None:
        self._path = path

    def initialize(self) -> None:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        with connect(self._path) as conn:
            conn.executescript(SCHEMA_SQL)

    def owner(self) -> Owner | None:
        with connect(self._path) as conn:
            row = conn.execute("SELECT salt, verifier FROM owner WHERE id = 1").fetchone()
        if row is None:
            return None
        return Owner(salt=bytes(row["salt"]), verifier=bytes(row["verifier"]))

    def replace_owner(self, owner: Owner) -> None:
        with connect(self._path) as conn:
            conn.execute("DELETE FROM sessions")
            conn.execute("DELETE FROM sign_in_attempts")
            conn.execute(
                """
                INSERT INTO owner (id, salt, verifier) VALUES (1, ?, ?)
                ON CONFLICT(id) DO UPDATE SET salt = excluded.salt, verifier = excluded.verifier
                """,
                (owner.salt, owner.verifier),
            )

    def reserve_attempt(self, now: int) -> bool:
        cutoff = now - ATTEMPT_WINDOW_SECONDS
        with connect(self._path) as conn:
            conn.execute("DELETE FROM sign_in_attempts WHERE attempted_at < ?", (cutoff,))
            count = conn.execute("SELECT COUNT(*) FROM sign_in_attempts").fetchone()[0]
            if count >= MAX_ATTEMPTS_PER_WINDOW:
                return False
            conn.execute("INSERT INTO sign_in_attempts (attempted_at) VALUES (?)", (now,))
        return True

    def issue(self, owner: Owner, token_hash: bytes, expires_at: int, now: int) -> bool:
        with connect(self._path) as conn:
            row = conn.execute("SELECT salt, verifier FROM owner WHERE id = 1").fetchone()
            if row is None or bytes(row["verifier"]) != owner.verifier:
                return False
            conn.execute("DELETE FROM sessions WHERE expires_at <= ?", (now,))
            conn.execute(
                "INSERT INTO sessions (token_hash, expires_at, created_at) VALUES (?, ?, ?)",
                (token_hash, expires_at, now),
            )
        return True

    def active(self, token_hash: bytes, now: int) -> bool:
        with connect(self._path) as conn:
            conn.execute("DELETE FROM sessions WHERE expires_at <= ?", (now,))
            row = conn.execute(
                "SELECT 1 FROM sessions WHERE token_hash = ? AND expires_at > ?",
                (token_hash, now),
            ).fetchone()
        return row is not None

    def revoke(self, token_hash: bytes) -> None:
        with connect(self._path) as conn:
            conn.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash,))
