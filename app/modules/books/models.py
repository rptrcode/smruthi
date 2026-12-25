"""Domain dataclasses for Book & Reading Tracker."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class BookNote:
    id: str
    book_id: str
    note_type: str  # quote | note | summary
    page_number: int | None
    chapter: str
    content: str
    created_at: str = ""


@dataclass(frozen=True)
class Book:
    id: str
    title: str
    author: str
    isbn: str
    format: str  # physical | ebook | audiobook
    language: str
    status: str  # wishlist | to_read | reading | finished | paused | dnf
    total_pages: int | None
    current_page: int
    rating: int | None
    started_on: str | None
    finished_on: str | None
    lent_to: str
    lent_on: str | None
    shelf_location: str
    tags: list[str] = field(default_factory=list)
    review: str = ""
    notes: list[BookNote] = field(default_factory=list)
    created_at: str = ""
    updated_at: str = ""

    @property
    def progress_percent(self) -> int:
        if self.status == "finished":
            return 100
        if not self.total_pages or self.total_pages <= 0:
            return 0
        pct = round((self.current_page / self.total_pages) * 100)
        return max(0, min(100, pct))


@dataclass(frozen=True)
class BooksSummary:
    total: int
    reading_now: int
    finished_this_year: int
    pages_read: int
    lent_out: int
    by_status: dict[str, int] = field(default_factory=dict)
