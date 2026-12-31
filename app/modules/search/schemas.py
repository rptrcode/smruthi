"""Pydantic HTTP response schemas for Universal Search."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

SearchEntityLiteral = Literal["journal", "record", "book", "book_note", "task", "habit"]
ALL_SEARCH_TYPES: tuple[SearchEntityLiteral, ...] = (
    "journal",
    "record",
    "book",
    "book_note",
    "task",
    "habit",
)


class SearchHitOut(BaseModel):
    id: str
    entity_type: SearchEntityLiteral
    title: str
    subtitle: str = ""
    snippet: str = ""
    badge: str = ""
    parent_id: str | None = None
    entry_at_utc: str | None = None


class SearchResponseOut(BaseModel):
    query: str
    total: int
    groups: dict[SearchEntityLiteral, list[SearchHitOut]] = Field(default_factory=dict)
