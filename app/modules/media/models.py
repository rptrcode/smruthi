"""Domain dataclasses for media attachments and voice notes."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class StoredAttachment:
    id: str
    entity_type: str  # "journal_entry" | "task" | "record"
    entity_id: str
    media_type: str  # "PHOTO" | "AUDIO" | "VIDEO" | "PDF"
    original_filename: str
    content_type: str
    stored_path: str  # relative to media_dir
    size_bytes: int
    caption: str
    client_ref: str | None
    display_order: int | None
    created_at: str


@dataclass(frozen=True)
class VoiceNote:
    id: str
    original_filename: str
    content_type: str
    stored_path: str  # relative to media_dir
    size_bytes: int
    duration_seconds: float | None
    status: str  # "pending" | "processing" | "ready" | "failed"
    transcript: str
    edited_transcript: str | None
    error_message: str | None
    linked_entry_id: str | None
    linked_task_id: str | None
    client_ref: str | None
    created_at: str
    updated_at: str

    @property
    def effective_transcript(self) -> str:
        if self.edited_transcript is not None:
            return self.edited_transcript
        return self.transcript
