"""Domain dataclasses for the journal module."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

EntryStatus = Literal["active", "trash", "all"]


@dataclass(frozen=True)
class JournalBook:
    id: str
    name: str
    subtitle: str


@dataclass(frozen=True)
class MediaAttachment:
    id: str
    type: str  # PHOTO | VIDEO | AUDIO | PDF
    caption: str
    artwork: str
    duration_or_size: str | None = None


@dataclass(frozen=True)
class EntryLocation:
    place_name: str
    region: str
    latitude: float
    longitude: float


@dataclass(frozen=True)
class JournalEntry:
    id: str
    journal_id: str
    title: str
    body: str
    entry_date: str  # YYYY-MM-DD
    time_label: str
    entry_at_utc: str | None = None
    tags: list[str] = field(default_factory=list)
    media: list[MediaAttachment] = field(default_factory=list)
    location: EntryLocation | None = None
    trashed_at_ms: int | None = None
