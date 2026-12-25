"""FastAPI dependency wiring for the settings module."""

from __future__ import annotations

from fastapi import Request

from app.modules.settings.repository import SqliteSettingsRepository
from app.modules.settings.service import SettingsService


def get_settings_service(request: Request) -> SettingsService:
    repository = SqliteSettingsRepository(request.app.state.database_path)
    return SettingsService(repository)
