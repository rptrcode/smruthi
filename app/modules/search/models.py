"""Domain dataclasses for Universal Search."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class SearchHit:
    id: str
    entity_type: str  # journal | record | book | book_note | task | habit
    title: str
    subtitle: str = ""
    snippet: str = ""
    badge: str = ""
    parent_id: str | None = None
    entry_at_utc: str | None = None


@dataclass(frozen=True)
class SearchResponse:
    query: str
    total: int
    groups: dict[str, list[SearchHit]] = field(default_factory=dict)
