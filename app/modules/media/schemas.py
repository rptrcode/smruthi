"""Pydantic HTTP request and response schemas for media attachments and voice notes."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

EntityTypeLiteral = Literal["journal_entry", "task", "record", "book"]
AttachmentMediaType = Literal["PHOTO", "AUDIO", "VIDEO", "PDF"]
VoiceStatusLiteral = Literal["pending", "processing", "ready", "failed"]


class AttachmentOut(BaseModel):
    id: str
    entity_type: EntityTypeLiteral
    entity_id: str
    media_type: AttachmentMediaType
    original_filename: str
    content_type: str
    size_bytes: int
    caption: str
    client_ref: str | None = None
    display_order: int | None = None
    file_url: str
    created_at: str


class VoiceNoteOut(BaseModel):
    id: str
    original_filename: str
    content_type: str
    size_bytes: int
    duration_seconds: float | None = None
    status: VoiceStatusLiteral
    transcript: str
    edited_transcript: str | None = None
    effective_transcript: str
    error_message: str | None = None
    linked_entry_id: str | None = None
    linked_task_id: str | None = None
    client_ref: str | None = None
    audio_url: str
    created_at: str
    updated_at: str


class VoiceNoteTranscriptUpdate(BaseModel):
    edited_transcript: str = Field(..., max_length=20000)


class VoiceNoteToJournalRequest(BaseModel):
    journal_id: str = Field(default="daily", min_length=1, max_length=64)
    title: str = Field(default="", max_length=240)
    entry_date: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    tags: list[str] = Field(default_factory=list)


class VoiceNoteToTaskRequest(BaseModel):
    title: str = Field(default="", max_length=300)
    due_date: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    priority: int = Field(default=4, ge=1, le=4)
    project_id: str | None = None


class VoiceNotePromotionOut(BaseModel):
    voice_note: VoiceNoteOut
    created_id: str
