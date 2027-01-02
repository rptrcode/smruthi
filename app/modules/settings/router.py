"""Thin FastAPI router for UI-configurable user app settings."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.config import DEFAULT_CONFIG_PATH, load_config
from app.modules.auth.dependencies import AuthDep
from app.modules.settings.dependencies import get_settings_service
from app.modules.settings.models import AppSettings
from app.modules.settings.schemas import AppSettingsOut, AppSettingsUpdate, SystemInfoOut
from app.modules.settings.service import SettingsService

router = APIRouter(prefix="/api/settings", tags=["settings"])


def _serialize(settings: AppSettings) -> AppSettingsOut:
    return AppSettingsOut(
        default_tab=settings.default_tab,  # type: ignore[arg-type]
        theme=settings.theme,  # type: ignore[arg-type]
        theme_style=settings.theme_style,  # type: ignore[arg-type]
        language=settings.language,  # type: ignore[arg-type]
        show_icon_labels=settings.show_icon_labels,
        text_size=settings.text_size,  # type: ignore[arg-type]
        default_region=settings.default_region,
        default_journal_book=settings.default_journal_book,
        default_task_view=settings.default_task_view,  # type: ignore[arg-type]
        default_task_priority=settings.default_task_priority,
        show_completed_tasks=settings.show_completed_tasks,
        task_reminders_enabled=settings.task_reminders_enabled,
        default_task_reminder_time=settings.default_task_reminder_time,
        habit_reminder_enabled=settings.habit_reminder_enabled,
        habit_reminder_time=settings.habit_reminder_time,
        journal_reminder_enabled=settings.journal_reminder_enabled,
        journal_reminder_time=settings.journal_reminder_time,
        journal_templates=settings.journal_templates,  # type: ignore[arg-type]
        saved_views=settings.saved_views,  # type: ignore[arg-type]
        updated_at=settings.updated_at,
    )


@router.get("", response_model=AppSettingsOut)
def get_settings(
    service: SettingsService = Depends(get_settings_service),
) -> AppSettingsOut:
    return _serialize(service.get_settings())


@router.put("", response_model=AppSettingsOut)
def update_settings(
    payload: AppSettingsUpdate,
    service: SettingsService = Depends(get_settings_service),
) -> AppSettingsOut:
    return _serialize(service.update_settings(payload))


@router.post("/reset", response_model=AppSettingsOut)
def reset_settings(
    service: SettingsService = Depends(get_settings_service),
) -> AppSettingsOut:
    return _serialize(service.reset_settings())


@router.get("/system-info", response_model=SystemInfoOut)
def get_system_info(
    auth: AuthDep,
) -> SystemInfoOut:
    cfg = load_config()
    return SystemInfoOut(
        auth_enforced=auth.is_enforced(),
        session_hours=cfg.auth.session_hours,
        transcription_backend=cfg.transcription.backend,
        transcription_model=cfg.transcription.model,
        max_upload_mb=cfg.storage.max_upload_mb,
        backup_age_configured=bool(cfg.backup.age_recipient),
        config_source="config.yaml" if DEFAULT_CONFIG_PATH.exists() else "built-in defaults",
    )
