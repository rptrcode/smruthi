"""Domain dataclasses for Unified Records (Personal Memory Vault)."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class RecordItem:
    id: str
    record_type: str
    title: str
    subtitle: str
    status: str
    location_or_storage: str
    primary_date: str | None
    expiry_or_next_date: str | None
    rating: int | None
    notes: str
    tags: list[str] = field(default_factory=list)
    attributes: dict[str, str] = field(default_factory=dict)
    created_at: str = ""
    updated_at: str = ""


@dataclass(frozen=True)
class RecordsSummary:
    total: int
    expiring_soon: int
    by_type: dict[str, int] = field(default_factory=dict)
