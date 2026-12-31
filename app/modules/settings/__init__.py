"""Settings feature module public exports."""

from pathlib import Path

from app.modules.settings.models import AppSettings
from app.modules.settings.repository import YamlSettingsRepository
from app.modules.settings.router import router
from app.modules.settings.service import SettingsService


def load_settings(user_settings_path: Path) -> AppSettings:
    """Load current owner preferences through the settings module contract."""
    return SettingsService(YamlSettingsRepository(user_settings_path)).get_settings()

__all__ = ["load_settings", "router"]
