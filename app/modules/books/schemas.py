"""Pydantic HTTP request and response schemas for Book & Reading Tracker."""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, field_validator

BookFormatLiteral = Literal["physical", "ebook", "audiobook"]
BookStatusLiteral = Literal["wishlist", "to_read", "reading", "finished", "paused", "dnf"]
BookNoteTypeLiteral = Literal["quote", "note", "summary"]


def _validate_iso_date(value: str | None, field_name: str) -> str | None:
    if value is None or value == "":
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    parts = cleaned.split("-")
    if len(parts) != 3 or not all(p.isdigit() for p in parts):
        raise ValueError(f"{field_name} must be in YYYY-MM-DD format")
    year, month, day = int(parts[0]), int(parts[1]), int(parts[2])
    date(year, month, day)
    return f"{year:04d}-{month:02d}-{day:02d}"


class BookNoteCreate(BaseModel):
    id: str | None = Field(default=None, min_length=1, max_length=64)
    note_type: BookNoteTypeLiteral = "quote"
    page_number: int | None = Field(default=None, ge=0, le=50000)
    chapter: str = Field(default="", max_length=160)
    content: str = Field(..., min_length=1, max_length=10000)

    @field_validator("content")
    @classmethod
    def check_content(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Note content cannot be empty")
        return cleaned


class BookNoteOut(BaseModel):
    id: str
    book_id: str
    note_type: BookNoteTypeLiteral
    page_number: int | None = None
    chapter: str
    content: str
    created_at: str


class BookCreate(BaseModel):
    id: str | None = Field(default=None, min_length=1, max_length=64)
    title: str = Field(..., min_length=1, max_length=240)
    author: str = Field(default="", max_length=240)
    isbn: str = Field(default="", max_length=40)
    format: BookFormatLiteral = "physical"
    language: str = Field(default="English", max_length=60)
    status: BookStatusLiteral = "to_read"
    total_pages: int | None = Field(default=None, ge=1, le=50000)
    current_page: int = Field(default=0, ge=0, le=50000)
    rating: int | None = Field(default=None, ge=1, le=5)
    started_on: str | None = None
    finished_on: str | None = None
    lent_to: str = Field(default="", max_length=160)
    lent_on: str | None = None
    shelf_location: str = Field(default="", max_length=160)
    tags: list[str] = Field(default_factory=list)
    review: str = Field(default="", max_length=20000)

    @field_validator("title")
    @classmethod
    def check_title(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Book title cannot be empty")
        return cleaned

    @field_validator("started_on")
    @classmethod
    def check_started_on(cls, v: str | None) -> str | None:
        return _validate_iso_date(v, "started_on")

    @field_validator("finished_on")
    @classmethod
    def check_finished_on(cls, v: str | None) -> str | None:
        return _validate_iso_date(v, "finished_on")

    @field_validator("lent_on")
    @classmethod
    def check_lent_on(cls, v: str | None) -> str | None:
        return _validate_iso_date(v, "lent_on")


class BookUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=240)
    author: str | None = Field(default=None, max_length=240)
    isbn: str | None = Field(default=None, max_length=40)
    format: BookFormatLiteral | None = None
    language: str | None = Field(default=None, max_length=60)
    status: BookStatusLiteral | None = None
    total_pages: int | None = Field(default=None, ge=1, le=50000)
    current_page: int | None = Field(default=None, ge=0, le=50000)
    rating: int | None = Field(default=None, ge=1, le=5)
    started_on: str | None = None
    finished_on: str | None = None
    lent_to: str | None = Field(default=None, max_length=160)
    lent_on: str | None = None
    shelf_location: str | None = Field(default=None, max_length=160)
    tags: list[str] | None = None
    review: str | None = Field(default=None, max_length=20000)

    @field_validator("title")
    @classmethod
    def check_title(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Book title cannot be empty")
        return cleaned

    @field_validator("started_on")
    @classmethod
    def check_started_on(cls, v: str | None) -> str | None:
        return _validate_iso_date(v, "started_on")

    @field_validator("finished_on")
    @classmethod
    def check_finished_on(cls, v: str | None) -> str | None:
        return _validate_iso_date(v, "finished_on")

    @field_validator("lent_on")
    @classmethod
    def check_lent_on(cls, v: str | None) -> str | None:
        return _validate_iso_date(v, "lent_on")


class BookOut(BaseModel):
    id: str
    title: str
    author: str
    isbn: str
    format: BookFormatLiteral
    language: str
    status: BookStatusLiteral
    total_pages: int | None = None
    current_page: int
    progress_percent: int
    rating: int | None = None
    started_on: str | None = None
    finished_on: str | None = None
    lent_to: str
    lent_on: str | None = None
    shelf_location: str
    tags: list[str] = Field(default_factory=list)
    review: str
    notes: list[BookNoteOut] = Field(default_factory=list)
    created_at: str
    updated_at: str


class BooksSummaryOut(BaseModel):
    total: int
    reading_now: int
    finished_this_year: int
    pages_read: int
    lent_out: int
    by_status: dict[str, int] = Field(default_factory=dict)
