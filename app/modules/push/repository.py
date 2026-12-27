"""SQLite repository for Web Push subscriptions and delivery deduplication."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

from app.core.database import connect


@dataclass(frozen=True)
class PushSubscriptionRow:
    endpoint: str
    p256dh: str
    auth: str
    user_agent: str
    created_at: str


def initialize_schema(db_path: Path) -> None:
    with connect(db_path) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS push_subscriptions (
                endpoint TEXT PRIMARY KEY,
                p256dh TEXT NOT NULL,
                auth TEXT NOT NULL,
                user_agent TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS push_delivery_log (
                dedupe_key TEXT PRIMARY KEY,
                sent_at TEXT NOT NULL
            )
            """
        )


def upsert_subscription(db_path: Path, endpoint: str, p256dh: str, auth: str, user_agent: str) -> None:
    now = datetime.now(timezone.utc).isoformat()
    with connect(db_path) as conn:
        conn.execute(
            """
            INSERT INTO push_subscriptions (endpoint, p256dh, auth, user_agent, created_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(endpoint) DO UPDATE SET
                p256dh = excluded.p256dh,
                auth = excluded.auth,
                user_agent = excluded.user_agent
            """,
            (endpoint, p256dh, auth, user_agent, now),
        )


def delete_subscription(db_path: Path, endpoint: str) -> bool:
    with connect(db_path) as conn:
        cur = conn.execute("DELETE FROM push_subscriptions WHERE endpoint = ?", (endpoint,))
        return cur.rowcount > 0


def list_subscriptions(db_path: Path) -> list[PushSubscriptionRow]:
    with connect(db_path) as conn:
        rows = conn.execute(
            "SELECT endpoint, p256dh, auth, user_agent, created_at FROM push_subscriptions ORDER BY created_at DESC"
        ).fetchall()
    return [
        PushSubscriptionRow(
            endpoint=r[0],
            p256dh=r[1],
            auth=r[2],
            user_agent=r[3],
            created_at=r[4],
        )
        for r in rows
    ]


def mark_delivered_if_new(db_path: Path, dedupe_key: str) -> bool:
    now = datetime.now(timezone.utc).isoformat()
    with connect(db_path) as conn:
        cur = conn.execute(
            "INSERT OR IGNORE INTO push_delivery_log (dedupe_key, sent_at) VALUES (?, ?)",
            (dedupe_key, now),
        )
        return cur.rowcount > 0
