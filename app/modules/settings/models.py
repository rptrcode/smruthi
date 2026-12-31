"""Domain model for UI-configurable user app settings."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class AppSettings:
    default_tab: str
    theme: str
    theme_style: str
    language: str
    show_icon_labels: bool
    text_size: str
    default_region: str
    default_journal_book: str
    default_task_view: str
    default_task_priority: int
    show_completed_tasks: bool
    task_reminders_enabled: bool
    default_task_reminder_time: str
    habit_reminder_enabled: bool
    habit_reminder_time: str
    updated_at: str | None = None
