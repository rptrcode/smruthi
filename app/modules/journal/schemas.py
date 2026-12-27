"""Pydantic HTTP request and response schemas for the journal API."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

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
    tags: list[str] = Field(default_factory=list)
    media: list[MediaAttachmentIn] = Field(default_factory=list)
    location: EntryLocationSchema | None = None


class JournalEntryUpdate(BaseModel):
    journal_id: str | None = Field(default=None, min_length=1, max_length=64)
    title: str | None = Field(default=None, max_length=240)
    body: str | None = Field(default=None, max_length=20000)
    entry_date: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    time_label: str | None = Field(default=None, max_length=40)
    tags: list[str] | None = None
    location: EntryLocationSchema | None = None


class JournalEntryOut(BaseModel):
    id: str
    journal_id: str
    title: str
    body: str
    entry_date: str
    time_label: str
    tags: list[str] = Field(default_factory=list)
    media: list[MediaAttachmentOut] = Field(default_factory=list)
    location: EntryLocationSchema | None = None
    trashed_at_ms: int | None = None
