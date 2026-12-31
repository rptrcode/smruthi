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
class EntryImportSummary:
    source_count: int
    created_count: int
    already_present_count: int
    dry_run: bool
