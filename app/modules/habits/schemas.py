"""Pydantic HTTP request and response schemas for the habits API."""

from __future__ import annotations

from datetime import date

from pydantic import BaseModel, Field, field_validator


def _validate_iso_date(value: str | None) -> str | None:
    if value is None or value == "":
        return None
    parts = value.split("-")
    if len(parts) != 3 or not all(p.isdigit() for p in parts):
        raise ValueError("date must be in YYYY-MM-DD format")
    year, month, day = int(parts[0]), int(parts[1]), int(parts[2])
    date(year, month, day)
    return f"{year:04d}-{month:02d}-{day:02d}"


def _clean_name(value: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("Habit name cannot be empty")
    return cleaned


class HabitCreate(BaseModel):
    id: str | None = Field(default=None, min_length=1, max_length=64)
    name: str = Field(..., min_length=1, max_length=120)
    color: str = Field(default="#10b981", max_length=20)

    @field_validator("name")
    @classmethod
    def check_name(cls, v: str) -> str:
        return _clean_name(v)


class HabitUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    color: str | None = Field(default=None, max_length=20)
    sort_order: int | None = None
    is_archived: bool | None = None

    @field_validator("name")
    @classmethod
    def check_name(cls, v: str | None) -> str | None:
        return None if v is None else _clean_name(v)


class HabitCheckInRequest(BaseModel):
    check_date: str | None = None

    @field_validator("check_date")
    @classmethod
    def check_date_iso(cls, v: str | None) -> str | None:
        return _validate_iso_date(v)


class HabitDayStatusOut(BaseModel):
    date: str
    completed: bool


class HabitOut(BaseModel):
    id: str
    name: str
    color: str
    sort_order: int
    is_archived: bool
    created_at: str
    checked_today: bool
    days: list[HabitDayStatusOut] = Field(default_factory=list)
