"""SQLite persistence for Unified Records (Personal Memory Vault)."""

from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Protocol

from app.core.database import connect
from app.modules.records.models import RecordItem, RecordsSummary

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS records (
    id TEXT PRIMARY KEY,
    record_type TEXT NOT NULL CHECK (
        record_type IN ('item', 'document', 'maintenance', 'health', 'person', 'place', 'book')
    ),
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active',
    location_or_storage TEXT NOT NULL DEFAULT '',
    primary_date TEXT,
    expiry_or_next_date TEXT,
    rating INTEGER CHECK (rating IS NULL OR (rating BETWEEN 1 AND 5)),
    notes TEXT NOT NULL DEFAULT '',
    tags_json TEXT NOT NULL DEFAULT '[]',
    attributes_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_records_type ON records(record_type);
CREATE INDEX IF NOT EXISTS idx_records_expiry ON records(expiry_or_next_date);
CREATE INDEX IF NOT EXISTS idx_records_status ON records(status);
"""


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def initialize_schema(path: Path) -> None:
    """Create the records table and indexes if they do not exist."""
    with connect(path) as conn:
        conn.executescript(SCHEMA_SQL)


class RecordsRepository(Protocol):
    def list_records(
        self,
        *,
        record_type: str | None = None,
        status: str | None = None,
        query: str | None = None,
        expiring_within_days: int | None = None,
        today: date | None = None,
    ) -> list[RecordItem]: ...

    def get_summary(self, *, expiring_within_days: int = 30, today: date | None = None) -> RecordsSummary: ...
    def get_record(self, record_id: str) -> RecordItem | None: ...
    def create_record(self, record: RecordItem) -> RecordItem: ...
    def update_record(self, record: RecordItem) -> RecordItem | None: ...
    def delete_record(self, record_id: str) -> bool: ...


class SqliteRecordsRepository:
    def __init__(self, path: Path) -> None:
        self._path = path

    def list_records(
        self,
        *,
        record_type: str | None = None,
        status: str | None = None,
        query: str | None = None,
        expiring_within_days: int | None = None,
        today: date | None = None,
    ) -> list[RecordItem]:
        clauses: list[str] = []
        params: list[object] = []

        if record_type and record_type != "all":
            clauses.append("record_type = ?")
            params.append(record_type)

        if status:
            clauses.append("LOWER(status) = ?")
            params.append(status.strip().lower())

        if query and query.strip():
            like = f"%{query.strip().lower()}%"
            clauses.append(
                "(LOWER(title) LIKE ? OR LOWER(subtitle) LIKE ? OR LOWER(location_or_storage) LIKE ? "
                "OR LOWER(notes) LIKE ? OR LOWER(tags_json) LIKE ? OR LOWER(attributes_json) LIKE ?)"
            )
            params.extend([like, like, like, like, like, like])

        if expiring_within_days is not None:
            ref_today = today or date.today()
            horizon = (ref_today + timedelta(days=expiring_within_days)).isoformat()
            clauses.append("expiry_or_next_date IS NOT NULL AND expiry_or_next_date <= ?")
            params.append(horizon)

        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        order_sql = (
            "ORDER BY expiry_or_next_date ASC, updated_at DESC"
            if expiring_within_days is not None
            else "ORDER BY updated_at DESC, created_at DESC"
        )
        sql = f"SELECT * FROM records {where_sql} {order_sql}"

        with connect(self._path) as conn:
            rows = conn.execute(sql, params).fetchall()
        return [self._row_to_record(r) for r in rows]

    def get_summary(
        self, *, expiring_within_days: int = 30, today: date | None = None
    ) -> RecordsSummary:
        ref_today = today or date.today()
        horizon = (ref_today + timedelta(days=expiring_within_days)).isoformat()
        with connect(self._path) as conn:
            total = int(conn.execute("SELECT COUNT(*) FROM records").fetchone()[0])
            expiring = int(
                conn.execute(
                    "SELECT COUNT(*) FROM records WHERE expiry_or_next_date IS NOT NULL AND expiry_or_next_date <= ?",
                    (horizon,),
                ).fetchone()[0]
            )
            rows = conn.execute(
                "SELECT record_type, COUNT(*) AS cnt FROM records GROUP BY record_type"
            ).fetchall()
        by_type = {str(r["record_type"]): int(r["cnt"]) for r in rows}
        return RecordsSummary(total=total, expiring_soon=expiring, by_type=by_type)

    def get_record(self, record_id: str) -> RecordItem | None:
        with connect(self._path) as conn:
            row = conn.execute("SELECT * FROM records WHERE id = ?", (record_id,)).fetchone()
        return self._row_to_record(row) if row is not None else None

    def create_record(self, record: RecordItem) -> RecordItem:
        rec_id = record.id or f"rec-{uuid.uuid4().hex[:10]}"
        now = _utc_now_iso()
        with connect(self._path) as conn:
            conn.execute(
                """
                INSERT INTO records (
                    id, record_type, title, subtitle, status, location_or_storage,
                    primary_date, expiry_or_next_date, rating, notes,
                    tags_json, attributes_json, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    rec_id,
                    record.record_type,
                    record.title,
                    record.subtitle,
                    record.status,
                    record.location_or_storage,
                    record.primary_date,
                    record.expiry_or_next_date,
                    record.rating,
                    record.notes,
                    json.dumps(record.tags),
                    json.dumps(record.attributes),
                    now,
                    now,
                ),
            )
        saved = self.get_record(rec_id)
        assert saved is not None
        return saved

    def update_record(self, record: RecordItem) -> RecordItem | None:
        now = _utc_now_iso()
        with connect(self._path) as conn:
            cursor = conn.execute(
                """
                UPDATE records
                SET record_type = ?,
                    title = ?,
                    subtitle = ?,
                    status = ?,
                    location_or_storage = ?,
                    primary_date = ?,
                    expiry_or_next_date = ?,
                    rating = ?,
                    notes = ?,
                    tags_json = ?,
                    attributes_json = ?,
                    updated_at = ?
                WHERE id = ?
                """,
                (
                    record.record_type,
                    record.title,
                    record.subtitle,
                    record.status,
                    record.location_or_storage,
                    record.primary_date,
                    record.expiry_or_next_date,
                    record.rating,
                    record.notes,
                    json.dumps(record.tags),
                    json.dumps(record.attributes),
                    now,
                    record.id,
                ),
            )
            if cursor.rowcount == 0:
                return None
        return self.get_record(record.id)

    def delete_record(self, record_id: str) -> bool:
        with connect(self._path) as conn:
            cursor = conn.execute("DELETE FROM records WHERE id = ?", (record_id,))
        return cursor.rowcount > 0

    @staticmethod
    def _row_to_record(row: sqlite3.Row) -> RecordItem:
        return RecordItem(
            id=row["id"],
            record_type=row["record_type"],
            title=row["title"],
            subtitle=row["subtitle"],
            status=row["status"],
            location_or_storage=row["location_or_storage"],
            primary_date=row["primary_date"],
            expiry_or_next_date=row["expiry_or_next_date"],
            rating=int(row["rating"]) if row["rating"] is not None else None,
            notes=row["notes"],
            tags=json.loads(row["tags_json"] or "[]"),
            attributes=json.loads(row["attributes_json"] or "{}"),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )
