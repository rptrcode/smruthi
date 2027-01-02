"""Pydantic response schemas for the Today overview endpoint."""

from __future__ import annotations

from pydantic import BaseModel, Field


class TodayTaskItem(BaseModel):
    id: str
    title: str
    priority: int
    due_date: str | None = None
    reminder_time: str | None = None
    project_id: str | None = None
    is_overdue: bool = False


class TodayHabitItem(BaseModel):
    id: str
    name: str
    color: str
    checked_today: bool


class TodayBookItem(BaseModel):
    id: str
    title: str
    author: str
    current_page: int
    total_pages: int | None = None
    progress_percent: int


class TodayRecordItem(BaseModel):
    id: str
    record_type: str
    title: str
    subtitle: str
    expiry_or_next_date: str | None = None
    status: str


class TodayJournalItem(BaseModel):
    id: str
    title: str
    snippet: str
    entry_date: str
    time_label: str
    years_ago: int = 0
    photo_id: str | None = None


class TodayOverviewCounts(BaseModel):
    tasks_due_today: int
    tasks_overdue: int
    habits_total: int
    habits_completed_today: int
    books_reading: int
    records_expiring_soon: int
    today_notes_count: int
    on_this_day_count: int


class TodayOverviewOut(BaseModel):
    date: str
    counts: TodayOverviewCounts
    tasks: list[TodayTaskItem] = Field(default_factory=list)
    habits: list[TodayHabitItem] = Field(default_factory=list)
    reading_books: list[TodayBookItem] = Field(default_factory=list)
    expiring_records: list[TodayRecordItem] = Field(default_factory=list)
    today_notes: list[TodayJournalItem] = Field(default_factory=list)
    on_this_day: list[TodayJournalItem] = Field(default_factory=list)
