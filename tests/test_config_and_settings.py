"""Tests for server-side YAML config loading and UI-configurable /api/settings."""

from __future__ import annotations

from pathlib import Path

import pytest
import yaml
from fastapi.testclient import TestClient

from app.core.config import load_config
from app.main import app


def test_yaml_config_loading_and_env_overrides(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    cfg_file = tmp_path / "config.yaml"
    cfg_file.write_text(
        """
server:
  host: "0.0.0.0"
  port: 9999
  cors_origins:
    - "https://smruthi.example.com"
storage:
  db_path: "custom/smruthi.db"
  media_dir: "custom/media"
dev:
  seed_starter_data: false
""".strip(),
        encoding="utf-8",
    )

    monkeypatch.setenv("SMRUTHI_CONFIG_PATH", str(cfg_file))
    monkeypatch.delenv("SMRUTHI_HOST", raising=False)
    monkeypatch.delenv("SMRUTHI_PORT", raising=False)
    monkeypatch.delenv("SMRUTHI_DB_PATH", raising=False)
    monkeypatch.delenv("SMRUTHI_SEED_STARTER_DATA", raising=False)

    cfg = load_config()
    assert cfg.server.host == "0.0.0.0"
    assert cfg.server.port == 9999
    assert cfg.server.cors_origins == ("https://smruthi.example.com",)
    assert cfg.storage.db_path == (tmp_path / "custom" / "smruthi.db").resolve()
    assert cfg.storage.media_dir == (tmp_path / "custom" / "media").resolve()
    assert cfg.dev.seed_starter_data is False

    # Env vars must override YAML
    monkeypatch.setenv("SMRUTHI_PORT", "9175")
    monkeypatch.setenv("SMRUTHI_SEED_STARTER_DATA", "true")
    overridden = load_config()
    assert overridden.server.port == 9175
    assert overridden.dev.seed_starter_data is True


def test_seed_starter_data_false_skips_demo_entries(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    db_file = tmp_path / "clean.db"
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(db_file))
    monkeypatch.setenv("SMRUTHI_SEED_STARTER_DATA", "false")
    with TestClient(app) as client:
        entries = client.get("/api/journal/entries").json()
        assert entries == []


def test_app_settings_get_update_reset_and_validation(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    db_file = tmp_path / "settings.db"
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(db_file))
    with TestClient(app) as client:
        defaults = client.get("/api/settings")
        assert defaults.status_code == 200
        default_data = defaults.json()
        assert len(default_data["journal_templates"]) >= 5
        assert len(default_data["saved_views"]) >= 4
        assert {k: v for k, v in default_data.items() if k not in {"journal_templates", "saved_views"}} == {
            "default_tab": "today",
            "theme": "system",
            "theme_style": "aurora",
            "language": "kn",
            "show_icon_labels": True,
            "text_size": "standard",
            "default_region": "Karnataka",
            "default_journal_book": "daily",
            "default_task_view": "today",
            "default_task_priority": 4,
            "show_completed_tasks": False,
            "task_reminders_enabled": True,
            "default_task_reminder_time": "09:00",
            "habit_reminder_enabled": True,
            "habit_reminder_time": "20:00",
            "journal_reminder_enabled": False,
            "journal_reminder_time": "21:00",
            "updated_at": None,
        }

        updated = client.put(
            "/api/settings",
            json={
                "default_tab": "books",
                "theme": "dark",
                "theme_style": "editorial",
                "language": "en",
                "show_icon_labels": False,
                "text_size": "large",
                "default_journal_book": "ideas",
                "default_task_view": "all",
                "default_task_priority": 2,
                "show_completed_tasks": True,
                "task_reminders_enabled": False,
                "default_task_reminder_time": "08:30",
                "habit_reminder_enabled": True,
                "habit_reminder_time": "21:15",
            },
        )
        assert updated.status_code == 200
        data = updated.json()
        assert data["default_tab"] == "books"
        assert data["theme"] == "dark"
        assert data["theme_style"] == "editorial"
        assert data["language"] == "en"
        assert data["show_icon_labels"] is False
        assert data["text_size"] == "large"
        assert data["default_journal_book"] == "ideas"
        assert data["default_task_view"] == "all"
        assert data["default_task_priority"] == 2
        assert data["show_completed_tasks"] is True
        assert data["task_reminders_enabled"] is False
        assert data["default_task_reminder_time"] == "08:30"
        assert data["habit_reminder_time"] == "21:15"
        assert data["default_region"] == "Karnataka"
        assert data["updated_at"] is not None
        settings_file = db_file.parent / "user-settings.yaml"
        stored_settings = yaml.safe_load(settings_file.read_text(encoding="utf-8"))
        assert stored_settings["language"] == "en"
        assert stored_settings["default_tab"] == "books"
        assert settings_file.stat().st_mode & 0o777 == 0o600

        sys_info = client.get("/api/settings/system-info")
        assert sys_info.status_code == 200
        info = sys_info.json()
        assert info["transcription_backend"] in {"stub", "faster-whisper"}
        assert info["max_upload_mb"] >= 1
        assert info["session_hours"] >= 1
        assert isinstance(info["auth_enforced"], bool)

        bad = client.put("/api/settings", json={"default_tab": "unknown"})
        assert bad.status_code == 422

        bad_style = client.put("/api/settings", json={"theme_style": "neon-9000"})
        assert bad_style.status_code == 422

        bad_lang = client.put("/api/settings", json={"language": "fr"})
        assert bad_lang.status_code == 422

        bad_text_size = client.put("/api/settings", json={"text_size": "huge"})
        assert bad_text_size.status_code == 422

        larger_text_size = client.put("/api/settings", json={"text_size": "extra_extra_large"})
        assert larger_text_size.status_code == 200
        assert larger_text_size.json()["text_size"] == "extra_extra_large"

        bad_time = client.put("/api/settings", json={"habit_reminder_time": "25:99"})
        assert bad_time.status_code == 422

        reset = client.post("/api/settings/reset")
        assert reset.status_code == 200
        assert reset.json()["default_tab"] == "today"
        assert reset.json()["theme"] == "system"
        assert reset.json()["theme_style"] == "aurora"
        assert reset.json()["language"] == "kn"
        assert reset.json()["show_icon_labels"] is True
        assert reset.json()["text_size"] == "standard"
        assert reset.json()["task_reminders_enabled"] is True
        assert reset.json()["habit_reminder_time"] == "20:00"
        assert reset.json()["updated_at"] is None
        assert not settings_file.exists()
