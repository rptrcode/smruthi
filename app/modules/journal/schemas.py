"""Pydantic HTTP request and response schemas for the journal API."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Literal

from pydantic import BaseModel, Field, field_validator

MediaTypeLiteral = Literal["PHOTO", "VIDEO", "AUDIO", "PDF"]


class JournalBookOut(BaseModel):
    id: str
    name: str
    subtitle: str


class MediaAttachmentIn(BaseModel):
    type: MediaTypeLiteral = "PHOTO"
    caption: str = ""
    artwork: str = "SPA_SUNSET"
    duration_or_size: str | None = None


class MediaAttachmentOut(BaseModel):
    id: str
    type: MediaTypeLiteral
    caption: str
    artwork: str
    duration_or_size: str | None = None


class EntryLocationSchema(BaseModel):
    place_name: str = Field(min_length=1, max_length=160)
    region: str = Field(default="Karnataka", max_length=120)
    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)


class JournalEntryCreate(BaseModel):
    id: str | None = Field(default=None, min_length=1, max_length=64)
    journal_id: str = Field(default="daily", min_length=1, max_length=64)
    title: str = Field(default="", max_length=240)
    body: str = Field(default="", max_length=20000)
    entry_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    time_label: str = Field(default="12:00 PM IST", max_length=40)
    entry_at_utc: str | None = None
    tags: list[str] = Field(default_factory=list)
    media: list[MediaAttachmentIn] = Field(default_factory=list)
    location: EntryLocationSchema | None = None

    @field_validator("entry_at_utc")
    @classmethod
    def normalize_entry_timestamp(cls, value: str | None) -> str | None:
        return _normalize_utc_timestamp(value)


class JournalEntryUpdate(BaseModel):
    journal_id: str | None = Field(default=None, min_length=1, max_length=64)
    title: str | None = Field(default=None, max_length=240)
    body: str | None = Field(default=None, max_length=20000)
    entry_date: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    time_label: str | None = Field(default=None, max_length=40)
    entry_at_utc: str | None = None
    tags: list[str] | None = None
    location: EntryLocationSchema | None = None

    @field_validator("entry_at_utc")
    @classmethod
    def normalize_entry_timestamp(cls, value: str | None) -> str | None:
        return _normalize_utc_timestamp(value)


class JournalEntryOut(BaseModel):
    id: str
    journal_id: str
    title: str
    body: str
    entry_date: str
    time_label: str
    entry_at_utc: str | None = None
    tags: list[str] = Field(default_factory=list)
    media: list[MediaAttachmentOut] = Field(default_factory=list)
    location: EntryLocationSchema | None = None
    trashed_at_ms: int | None = None


def _normalize_utc_timestamp(value: str | None) -> str | None:
    if value is None:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValueError("entry_at_utc must be an ISO-8601 timestamp") from exc
    if parsed.tzinfo is None or parsed.utcoffset() != timedelta(0):
        raise ValueError("entry_at_utc must include a UTC timezone")
    return parsed.astimezone(timezone.utc).isoformat(timespec="microseconds").replace("+00:00", "Z")
