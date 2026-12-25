"""SQLite persistence for UI-configurable user app settings."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Protocol

from app.core.database import connect

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
"""


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def initialize_schema(path: Path) -> None:
    """Create the app_settings table if it does not exist."""
    with connect(path) as connection:
        connection.executescript(SCHEMA_SQL)


class SettingsRepository(Protocol):
    def get_all(self) -> tuple[dict[str, Any], str | None]: ...
    def upsert_many(self, values: dict[str, Any]) -> tuple[dict[str, Any], str | None]: ...
    def clear_all(self) -> None: ...


class SqliteSettingsRepository:
    """SQLite key-value store for UI-configurable preferences."""

    def __init__(self, path: Path) -> None:
        self._path = path

    def get_all(self) -> tuple[dict[str, Any], str | None]:
        with connect(self._path) as conn:
            rows = conn.execute(
                "SELECT key, value_json, updated_at FROM app_settings"
            ).fetchall()
        values: dict[str, Any] = {}
        latest_updated: str | None = None
        for row in rows:
            values[row["key"]] = json.loads(row["value_json"])
            ts = row["updated_at"]
            if latest_updated is None or ts > latest_updated:
                latest_updated = ts
        return values, latest_updated

    def upsert_many(self, values: dict[str, Any]) -> tuple[dict[str, Any], str | None]:
        now = _utc_now_iso()
        with connect(self._path) as conn:
            for key, val in values.items():
                conn.execute(
                    """
                    INSERT INTO app_settings (key, value_json, updated_at)
                    VALUES (?, ?, ?)
                    ON CONFLICT(key) DO UPDATE SET
                        value_json = excluded.value_json,
                        updated_at = excluded.updated_at
                    """,
                    (key, json.dumps(val), now),
                )
        return self.get_all()

    def clear_all(self) -> None:
        with connect(self._path) as conn:
            conn.execute("DELETE FROM app_settings")
