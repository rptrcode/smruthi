"""Business rules for UI-configurable user app settings."""

from __future__ import annotations

from typing import Any

from app.modules.settings.models import AppSettings
from app.modules.settings.repository import SettingsRepository
from app.modules.settings.schemas import AppSettingsUpdate

DEFAULT_SETTINGS = AppSettings()


class SettingsService:
    """Read, update, and reset persisted UI-configurable preferences."""

    def __init__(self, repository: SettingsRepository) -> None:
        self._repository = repository

    def get_settings(self) -> AppSettings:
        stored, updated_at = self._repository.get_all()
        return self._merge(stored, updated_at)

    def update_settings(self, payload: AppSettingsUpdate) -> AppSettings:
        updates = payload.model_dump(exclude_none=True)
        if not updates:
            return self.get_settings()
        stored, updated_at = self._repository.upsert_many(updates)
        return self._merge(stored, updated_at)

    def reset_settings(self) -> AppSettings:
        self._repository.clear_all()
        return DEFAULT_SETTINGS

    @staticmethod
    def _merge(stored: dict[str, Any], updated_at: str | None) -> AppSettings:
        return AppSettings(
            default_tab=str(stored.get("default_tab", DEFAULT_SETTINGS.default_tab)),
            theme=str(stored.get("theme", DEFAULT_SETTINGS.theme)),
            theme_style=str(stored.get("theme_style", DEFAULT_SETTINGS.theme_style)),
            language=str(stored.get("language", DEFAULT_SETTINGS.language)),
            show_icon_labels=bool(
                stored.get("show_icon_labels", DEFAULT_SETTINGS.show_icon_labels)
            ),
            default_region=str(stored.get("default_region", DEFAULT_SETTINGS.default_region)),
            default_journal_book=str(
                stored.get("default_journal_book", DEFAULT_SETTINGS.default_journal_book)
            ),
            default_task_view=str(
                stored.get("default_task_view", DEFAULT_SETTINGS.default_task_view)
            ),
            default_task_priority=int(
                stored.get("default_task_priority", DEFAULT_SETTINGS.default_task_priority)
            ),
            show_completed_tasks=bool(
                stored.get("show_completed_tasks", DEFAULT_SETTINGS.show_completed_tasks)
            ),
            task_reminders_enabled=bool(
                stored.get("task_reminders_enabled", DEFAULT_SETTINGS.task_reminders_enabled)
            ),
            default_task_reminder_time=str(
                stored.get(
                    "default_task_reminder_time",
                    DEFAULT_SETTINGS.default_task_reminder_time,
                )
            ),
            habit_reminder_enabled=bool(
                stored.get("habit_reminder_enabled", DEFAULT_SETTINGS.habit_reminder_enabled)
            ),
            habit_reminder_time=str(
                stored.get("habit_reminder_time", DEFAULT_SETTINGS.habit_reminder_time)
            ),
            updated_at=updated_at,
        )
