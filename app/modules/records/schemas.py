"""Pydantic HTTP request and response schemas for Unified Records."""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, field_validator

RecordTypeLiteral = Literal[
    "item",
    "document",
    "maintenance",
    "health",
    "person",
    "place",
]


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


def _clean_attributes(raw: dict[str, str]) -> dict[str, str]:
    cleaned: dict[str, str] = {}
    for k, v in raw.items():
        key = k.strip()
        val = v.strip()
        if key and val:
            cleaned[key] = val
    return cleaned


class RecordCreate(BaseModel):
    id: str | None = Field(default=None, min_length=1, max_length=64)
    record_type: RecordTypeLiteral
    title: str = Field(..., min_length=1, max_length=240)
    subtitle: str = Field(default="", max_length=240)
    status: str = Field(default="active", max_length=60)
    location_or_storage: str = Field(default="", max_length=240)
    primary_date: str | None = None
    expiry_or_next_date: str | None = None
    rating: int | None = Field(default=None, ge=1, le=5)
    notes: str = Field(default="", max_length=10000)
    tags: list[str] = Field(default_factory=list)
    attributes: dict[str, str] = Field(default_factory=dict)

    @field_validator("title")
    @classmethod
    def check_title(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Record title cannot be empty")
        return cleaned

    @field_validator("primary_date")
    @classmethod
    def check_primary_date(cls, v: str | None) -> str | None:
        return _validate_iso_date(v, "primary_date")

    @field_validator("expiry_or_next_date")
    @classmethod
    def check_expiry_date(cls, v: str | None) -> str | None:
        return _validate_iso_date(v, "expiry_or_next_date")

    @field_validator("attributes")
    @classmethod
    def check_attributes(cls, v: dict[str, str]) -> dict[str, str]:
        return _clean_attributes(v)


class RecordUpdate(BaseModel):
    record_type: RecordTypeLiteral | None = None
    title: str | None = Field(default=None, min_length=1, max_length=240)
    subtitle: str | None = Field(default=None, max_length=240)
    status: str | None = Field(default=None, max_length=60)
    location_or_storage: str | None = Field(default=None, max_length=240)
    primary_date: str | None = None
    expiry_or_next_date: str | None = None
    rating: int | None = Field(default=None, ge=1, le=5)
    notes: str | None = Field(default=None, max_length=10000)
    tags: list[str] | None = None
    attributes: dict[str, str] | None = None

    @field_validator("title")
    @classmethod
    def check_title(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Record title cannot be empty")
        return cleaned

    @field_validator("primary_date")
    @classmethod
    def check_primary_date(cls, v: str | None) -> str | None:
        return _validate_iso_date(v, "primary_date")

    @field_validator("expiry_or_next_date")
    @classmethod
    def check_expiry_date(cls, v: str | None) -> str | None:
        return _validate_iso_date(v, "expiry_or_next_date")

    @field_validator("attributes")
    @classmethod
    def check_attributes(cls, v: dict[str, str] | None) -> dict[str, str] | None:
        return None if v is None else _clean_attributes(v)


class RecordOut(BaseModel):
    id: str
    record_type: RecordTypeLiteral
    title: str
    subtitle: str
    status: str
    location_or_storage: str
    primary_date: str | None = None
    expiry_or_next_date: str | None = None
    rating: int | None = None
    notes: str
    tags: list[str] = Field(default_factory=list)
    attributes: dict[str, str] = Field(default_factory=dict)
    created_at: str
    updated_at: str


class RecordsSummaryOut(BaseModel):
    total: int
    expiring_soon: int
    by_type: dict[str, int] = Field(default_factory=dict)
