"""Import-domain values for external diary data."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class DiariumEntry:
    source_id: int
    heading: str
    text_html: str
    latitude: float
    longitude: float


@dataclass(frozen=True)
class DiariumMedia:
    source_id: str
    entry_source_id: int
    display_order: int
    filename: str
    media_type: int
    data: bytes


@dataclass(frozen=True)
class DiariumTag:
    source_id: int
    name: str
    source_type: int
    color: str | None
    icon: str | None


@dataclass(frozen=True)
class DiariumEntryTag:
    entry_source_id: int
    tag_source_id: int
    tracking_value: str | None


@dataclass(frozen=True)
class DiariumEvent:
    source_id: int
    event_type: int
    content: str
    tag: str | None
    entry_source_id: int


@dataclass(frozen=True)
class EntryImportSummary:
    source_count: int
    created_count: int
    already_present_count: int
    dry_run: bool


@dataclass(frozen=True)
class MediaImportSummary:
    source_count: int
    created_count: int
    already_present_count: int
    skipped_missing_entry_count: int
    dry_run: bool


@dataclass(frozen=True)
class TagImportSummary:
    source_tag_count: int
    source_relationship_count: int
    regular_relationship_count: int
    tracker_value_count: int
    created_tag_count: int
    already_present_tag_count: int
    updated_entry_count: int
    skipped_missing_entry_count: int
    dry_run: bool


@dataclass(frozen=True)
class EventImportSummary:
    source_count: int
    updated_entry_count: int
    skipped_missing_entry_count: int
    skipped_empty_count: int
    dry_run: bool
