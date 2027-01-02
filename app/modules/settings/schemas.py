"""Pydantic HTTP request and response schemas for UI-configurable app settings."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator

DefaultTabType = Literal["today", "journal", "records", "books", "tasks", "habits"]
ThemeType = Literal["system", "light", "dark"]
ThemeStyleType = Literal["aurora", "editorial", "retro", "midnight", "vivid", "minimal"]
LanguageType = Literal["kn", "en"]
TaskViewDefaultType = Literal["all", "today", "upcoming", "someday"]
TextSizeType = Literal["compact", "standard", "large", "extra_large", "extra_extra_large"]


def _validate_hhmm(value: str | None, field_name: str) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    parts = cleaned.split(":")
    if len(parts) != 2 or not all(p.isdigit() for p in parts):
        raise ValueError(f"{field_name} must be in HH:MM format")
    hour, minute = int(parts[0]), int(parts[1])
    if not (0 <= hour <= 23 and 0 <= minute <= 59):
        raise ValueError(f"{field_name} must be a valid 24-hour time (00:00–23:59)")
    return f"{hour:02d}:{minute:02d}"


class JournalTemplateSchema(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    name: str = Field(min_length=1, max_length=80)
    title_prefix: str = Field(default="", max_length=120)
    body: str = Field(default="", max_length=4000)
    tags: list[str] = Field(default_factory=list)


class SavedViewSchema(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    label: str = Field(min_length=1, max_length=64)
    tab: DefaultTabType
    filter: str = Field(default="", max_length=160)


class AppSettingsUpdate(BaseModel):
    default_tab: DefaultTabType | None = None
    theme: ThemeType | None = None
    theme_style: ThemeStyleType | None = None
    language: LanguageType | None = None
    show_icon_labels: bool | None = None
    text_size: TextSizeType | None = None
    default_region: str | None = Field(default=None, min_length=1, max_length=120)
    default_journal_book: str | None = Field(default=None, min_length=1, max_length=64)
    default_task_view: TaskViewDefaultType | None = None
    default_task_priority: int | None = Field(default=None, ge=1, le=4)
    show_completed_tasks: bool | None = None
    task_reminders_enabled: bool | None = None
    default_task_reminder_time: str | None = None
    habit_reminder_enabled: bool | None = None
    habit_reminder_time: str | None = None
    journal_reminder_enabled: bool | None = None
    journal_reminder_time: str | None = None
    journal_templates: list[JournalTemplateSchema] | None = None
    saved_views: list[SavedViewSchema] | None = None

    @field_validator("default_region", "default_journal_book")
    @classmethod
    def strip_non_empty(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Setting value cannot be empty")
        return cleaned

    @field_validator("default_task_reminder_time")
    @classmethod
    def validate_default_task_time(cls, v: str | None) -> str | None:
        return _validate_hhmm(v, "default_task_reminder_time")

    @field_validator("habit_reminder_time")
    @classmethod
    def validate_habit_time(cls, v: str | None) -> str | None:
        return _validate_hhmm(v, "habit_reminder_time")

    @field_validator("journal_reminder_time")
    @classmethod
    def validate_journal_time(cls, v: str | None) -> str | None:
        return _validate_hhmm(v, "journal_reminder_time")


class AppSettingsOut(BaseModel):
    default_tab: DefaultTabType
    theme: ThemeType
    theme_style: ThemeStyleType
    language: LanguageType
    show_icon_labels: bool
    text_size: TextSizeType
    default_region: str
    default_journal_book: str
    default_task_view: TaskViewDefaultType
    default_task_priority: int
    show_completed_tasks: bool
    task_reminders_enabled: bool
    default_task_reminder_time: str
    habit_reminder_enabled: bool
    habit_reminder_time: str
    journal_reminder_enabled: bool = False
    journal_reminder_time: str = "21:00"
    journal_templates: list[JournalTemplateSchema] = Field(default_factory=list)
    saved_views: list[SavedViewSchema] = Field(default_factory=list)
    updated_at: str | None = None


class SystemInfoOut(BaseModel):
    """Read-only server runtime diagnostics (configured via server-side config.yaml / env)."""

    auth_enforced: bool
    session_hours: int
    transcription_backend: str
    transcription_model: str
    max_upload_mb: int
    backup_age_configured: bool
    config_source: str
