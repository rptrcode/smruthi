"""SQLite persistence for media attachments and voice notes."""

from __future__ import annotations

import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Protocol

from app.core.database import connect
from app.modules.media.models import StoredAttachment, VoiceNote

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS media_attachments (
    id TEXT PRIMARY KEY,
    entity_type TEXT NOT NULL CHECK (entity_type IN ('journal_entry', 'task', 'record', 'book')),
    entity_id TEXT NOT NULL,
    media_type TEXT NOT NULL CHECK (media_type IN ('PHOTO', 'AUDIO', 'VIDEO', 'PDF')),
    original_filename TEXT NOT NULL,
    content_type TEXT NOT NULL,
    stored_path TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    caption TEXT NOT NULL DEFAULT '',
    client_ref TEXT UNIQUE,
    display_order INTEGER,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_media_attachments_entity
    ON media_attachments(entity_type, entity_id);

CREATE TABLE IF NOT EXISTS voice_notes (
    id TEXT PRIMARY KEY,
    original_filename TEXT NOT NULL,
    content_type TEXT NOT NULL,
    stored_path TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    duration_seconds REAL,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'processing', 'ready', 'failed')),
    transcript TEXT NOT NULL DEFAULT '',
    edited_transcript TEXT,
    error_message TEXT,
    linked_entry_id TEXT REFERENCES journal_entries(id) ON DELETE SET NULL,
    linked_task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
    client_ref TEXT UNIQUE,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_voice_notes_created
    ON voice_notes(created_at DESC);
"""


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def initialize_schema(path: Path) -> None:
    """Create media_attachments and voice_notes tables if they do not exist."""
    with connect(path) as connection:
        connection.executescript(SCHEMA_SQL)
        columns = {row[1] for row in connection.execute("PRAGMA table_info(media_attachments)")}
        if "display_order" not in columns:
            connection.execute("ALTER TABLE media_attachments ADD COLUMN display_order INTEGER")


class MediaRepository(Protocol):
    def entity_exists(self, entity_type: str, entity_id: str) -> bool: ...
    def get_attachment(self, attachment_id: str) -> StoredAttachment | None: ...
    def get_attachment_by_client_ref(self, client_ref: str) -> StoredAttachment | None: ...
    def list_attachments(
        self,
        *,
        entity_type: str | None = None,
        entity_id: str | None = None,
        media_type: str | None = None,
    ) -> list[StoredAttachment]: ...
    def create_attachment(
        self,
        *,
        attachment_id: str,
        entity_type: str,
        entity_id: str,
        media_type: str,
        original_filename: str,
        content_type: str,
        stored_path: str,
        size_bytes: int,
        caption: str,
        client_ref: str | None,
        display_order: int | None = None,
    ) -> StoredAttachment: ...
    def delete_attachment(self, attachment_id: str) -> StoredAttachment | None: ...

    def get_voice_note(self, voice_note_id: str) -> VoiceNote | None: ...
    def get_voice_note_by_client_ref(self, client_ref: str) -> VoiceNote | None: ...
    def list_voice_notes(self) -> list[VoiceNote]: ...
    def create_voice_note(
        self,
        *,
        voice_note_id: str,
        original_filename: str,
        content_type: str,
        stored_path: str,
        size_bytes: int,
        duration_seconds: float | None,
        client_ref: str | None,
    ) -> VoiceNote: ...
    def update_voice_note(
        self, voice_note_id: str, *, fields: dict[str, object]
    ) -> VoiceNote | None: ...
    def delete_voice_note(self, voice_note_id: str) -> VoiceNote | None: ...


class SqliteMediaRepository:
    """SQLite-backed repository for attachments and voice notes."""

    def __init__(self, path: Path) -> None:
        self._path = path

    def entity_exists(self, entity_type: str, entity_id: str) -> bool:
        table_map = {
            "journal_entry": "journal_entries",
            "task": "tasks",
            "record": "records",
            "book": "books",
        }
        table = table_map[entity_type]
        with connect(self._path) as conn:
            row = conn.execute(f"SELECT 1 FROM {table} WHERE id = ?", (entity_id,)).fetchone()
        return row is not None

    def get_attachment(self, attachment_id: str) -> StoredAttachment | None:
        with connect(self._path) as conn:
            row = conn.execute(
                "SELECT * FROM media_attachments WHERE id = ?", (attachment_id,)
            ).fetchone()
        return self._row_to_attachment(row) if row else None

    def get_attachment_by_client_ref(self, client_ref: str) -> StoredAttachment | None:
        with connect(self._path) as conn:
            row = conn.execute(
                "SELECT * FROM media_attachments WHERE client_ref = ?", (client_ref,)
            ).fetchone()
        return self._row_to_attachment(row) if row else None

    def list_attachments(
        self,
        *,
        entity_type: str | None = None,
        entity_id: str | None = None,
        media_type: str | None = None,
    ) -> list[StoredAttachment]:
        clauses: list[str] = []
        params: list[object] = []
        if entity_type:
            clauses.append("entity_type = ?")
            params.append(entity_type)
        if entity_id:
            clauses.append("entity_id = ?")
            params.append(entity_id)
        if media_type:
            clauses.append("media_type = ?")
            params.append(media_type)
        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        with connect(self._path) as conn:
            rows = conn.execute(
                f"SELECT * FROM media_attachments {where_sql} "
                "ORDER BY CASE WHEN display_order IS NULL THEN 1 ELSE 0 END, "
                "display_order ASC, created_at DESC, id ASC",
                params,
            ).fetchall()
        return [self._row_to_attachment(r) for r in rows]

    def create_attachment(
        self,
        *,
        attachment_id: str,
        entity_type: str,
        entity_id: str,
        media_type: str,
        original_filename: str,
        content_type: str,
        stored_path: str,
        size_bytes: int,
        caption: str,
        client_ref: str | None,
        display_order: int | None = None,
    ) -> StoredAttachment:
        now = _utc_now_iso()
        with connect(self._path) as conn:
            conn.execute(
                """
                INSERT INTO media_attachments (
                    id, entity_type, entity_id, media_type, original_filename,
                    content_type, stored_path, size_bytes, caption, client_ref, display_order, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    attachment_id,
                    entity_type,
                    entity_id,
                    media_type,
                    original_filename,
                    content_type,
                    stored_path,
                    size_bytes,
                    caption,
                    client_ref,
                    display_order,
                    now,
                ),
            )
        att = self.get_attachment(attachment_id)
        assert att is not None
        return att

    def delete_attachment(self, attachment_id: str) -> StoredAttachment | None:
        existing = self.get_attachment(attachment_id)
        if not existing:
            return None
        with connect(self._path) as conn:
            conn.execute("DELETE FROM media_attachments WHERE id = ?", (attachment_id,))
        return existing

    # ---- Voice notes ----

    def get_voice_note(self, voice_note_id: str) -> VoiceNote | None:
        with connect(self._path) as conn:
            row = conn.execute(
                "SELECT * FROM voice_notes WHERE id = ?", (voice_note_id,)
            ).fetchone()
        return self._row_to_voice_note(row) if row else None

    def get_voice_note_by_client_ref(self, client_ref: str) -> VoiceNote | None:
        with connect(self._path) as conn:
            row = conn.execute(
                "SELECT * FROM voice_notes WHERE client_ref = ?", (client_ref,)
            ).fetchone()
        return self._row_to_voice_note(row) if row else None

    def list_voice_notes(self) -> list[VoiceNote]:
        with connect(self._path) as conn:
            rows = conn.execute(
                "SELECT * FROM voice_notes ORDER BY created_at DESC"
            ).fetchall()
        return [self._row_to_voice_note(r) for r in rows]

    def create_voice_note(
        self,
        *,
        voice_note_id: str,
        original_filename: str,
        content_type: str,
        stored_path: str,
        size_bytes: int,
        duration_seconds: float | None,
        client_ref: str | None,
    ) -> VoiceNote:
        now = _utc_now_iso()
        with connect(self._path) as conn:
            conn.execute(
                """
                INSERT INTO voice_notes (
                    id, original_filename, content_type, stored_path, size_bytes,
                    duration_seconds, status, transcript, edited_transcript, error_message,
                    linked_entry_id, linked_task_id, client_ref, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, 'pending', '', NULL, NULL, NULL, NULL, ?, ?, ?)
                """,
                (
                    voice_note_id,
                    original_filename,
                    content_type,
                    stored_path,
                    size_bytes,
                    duration_seconds,
                    client_ref,
                    now,
                    now,
                ),
            )
        note = self.get_voice_note(voice_note_id)
        assert note is not None
        return note

    def update_voice_note(
        self, voice_note_id: str, *, fields: dict[str, object]
    ) -> VoiceNote | None:
        with connect(self._path) as conn:
            exists = conn.execute(
                "SELECT 1 FROM voice_notes WHERE id = ?", (voice_note_id,)
            ).fetchone()
            if not exists:
                return None
            payload = dict(fields)
            payload["updated_at"] = _utc_now_iso()
            assignments = ", ".join(f"{col} = ?" for col in payload)
            conn.execute(
                f"UPDATE voice_notes SET {assignments} WHERE id = ?",
                [*payload.values(), voice_note_id],
            )
        return self.get_voice_note(voice_note_id)

    def delete_voice_note(self, voice_note_id: str) -> VoiceNote | None:
        existing = self.get_voice_note(voice_note_id)
        if not existing:
            return None
        with connect(self._path) as conn:
            conn.execute("DELETE FROM voice_notes WHERE id = ?", (voice_note_id,))
        return existing

    @staticmethod
    def new_id(prefix: str) -> str:
        return f"{prefix}-{uuid.uuid4().hex[:10]}"

    @staticmethod
    def _row_to_attachment(row: sqlite3.Row) -> StoredAttachment:
        return StoredAttachment(
            id=row["id"],
            entity_type=row["entity_type"],
            entity_id=row["entity_id"],
            media_type=row["media_type"],
            original_filename=row["original_filename"],
            content_type=row["content_type"],
            stored_path=row["stored_path"],
            size_bytes=int(row["size_bytes"]),
            caption=row["caption"],
            client_ref=row["client_ref"],
            display_order=row["display_order"],
            created_at=row["created_at"],
        )

    @staticmethod
    def _row_to_voice_note(row: sqlite3.Row) -> VoiceNote:
        return VoiceNote(
            id=row["id"],
            original_filename=row["original_filename"],
            content_type=row["content_type"],
            stored_path=row["stored_path"],
            size_bytes=int(row["size_bytes"]),
            duration_seconds=row["duration_seconds"],
            status=row["status"],
            transcript=row["transcript"],
            edited_transcript=row["edited_transcript"],
            error_message=row["error_message"],
            linked_entry_id=row["linked_entry_id"],
            linked_task_id=row["linked_task_id"],
            client_ref=row["client_ref"],
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )
