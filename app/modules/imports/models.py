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
