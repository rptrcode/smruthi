"""Domain model for UI-configurable user app settings."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class AppSettings:
    default_tab: str = "journal"
    theme: str = "system"
    theme_style: str = "aurora"
    language: str = "kn"
    show_icon_labels: bool = True
    default_region: str = "Karnataka"
    default_journal_book: str = "daily"
    default_task_view: str = "today"
    default_task_priority: int = 4
    show_completed_tasks: bool = False
    task_reminders_enabled: bool = True
    default_task_reminder_time: str = "09:00"
    habit_reminder_enabled: bool = True
    habit_reminder_time: str = "20:00"
    updated_at: str | None = None
