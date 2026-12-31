"""Business rules for UI-configurable user app settings."""

from __future__ import annotations

from typing import Any

from app.modules.settings.models import AppSettings
from app.modules.settings.interfaces import SettingsRepository
from app.modules.settings.schemas import AppSettingsUpdate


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
        return self.get_settings()

    @staticmethod
    def _merge(stored: dict[str, Any], updated_at: str | None) -> AppSettings:
        return AppSettings(**stored, updated_at=updated_at)
