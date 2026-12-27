"""Server-side YAML configuration loader with environment-variable overrides."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_CONFIG_PATH = PROJECT_ROOT / "config.yaml"
DEFAULT_CORS_ORIGINS = (
    "http://127.0.0.1:9170",
    "http://localhost:9170",
    "http://127.0.0.1:5173",
    "https://smruthi.siritech.cc",
)


@dataclass(frozen=True)
class ServerSettings:
    host: str = "127.0.0.1"
    port: int = 9170
    cors_origins: tuple[str, ...] = DEFAULT_CORS_ORIGINS


@dataclass(frozen=True)
class StorageSettings:
    db_path: Path = field(default_factory=lambda: (PROJECT_ROOT / "data" / "smruthi_core.db").resolve())
    media_dir: Path = field(default_factory=lambda: (PROJECT_ROOT / "data" / "media").resolve())
    max_upload_mb: int = 25


@dataclass(frozen=True)
class TranscriptionSettings:
    backend: str = "stub"
    model: str = "base"
    language: str | None = None


@dataclass(frozen=True)
class AuthSettings:
    enabled: bool = False
    session_hours: int = 8


@dataclass(frozen=True)
class BackupSettings:
    dir: Path = field(default_factory=lambda: (PROJECT_ROOT / "data" / "backups").resolve())
    age_recipient: str | None = None


@dataclass(frozen=True)
class PushSettings:
    vapid_public_key: str | None = None
    vapid_private_key: str | None = None
    vapid_subject: str = "mailto:owner@smruthi.local"


@dataclass(frozen=True)
class DevSettings:
    seed_starter_data: bool = True


@dataclass(frozen=True)
class AppConfig:
    server: ServerSettings = field(default_factory=ServerSettings)
    storage: StorageSettings = field(default_factory=StorageSettings)
    transcription: TranscriptionSettings = field(default_factory=TranscriptionSettings)
    auth: AuthSettings = field(default_factory=AuthSettings)
    backup: BackupSettings = field(default_factory=BackupSettings)
    push: PushSettings = field(default_factory=PushSettings)
    dev: DevSettings = field(default_factory=DevSettings)
    geocoding_url: str = "https://nominatim.openstreetmap.org/search"


def _resolve_path(raw: str | Path, base_dir: Path) -> Path:
    path = Path(raw).expanduser()
    if not path.is_absolute():
        path = base_dir / path
    return path.resolve()


def _parse_bool(raw: str) -> bool:
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _read_yaml(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {}
    loaded = yaml.safe_load(path.read_text(encoding="utf-8"))
    return loaded if isinstance(loaded, dict) else {}


def load_config(config_path: Path | None = None) -> AppConfig:
    """Load server YAML config (if present) and apply environment-variable overrides."""
    raw_env_config = os.environ.get("SMRUTHI_CONFIG_PATH")
    resolved_config_path = (
        config_path.expanduser().resolve()
        if config_path is not None
        else (Path(raw_env_config).expanduser().resolve() if raw_env_config else DEFAULT_CONFIG_PATH)
    )
    base_dir = resolved_config_path.parent if resolved_config_path.exists() else PROJECT_ROOT
    data = _read_yaml(resolved_config_path)

    server_raw = data.get("server") if isinstance(data.get("server"), dict) else {}
    storage_raw = data.get("storage") if isinstance(data.get("storage"), dict) else {}
    transcription_raw = (
        data.get("transcription") if isinstance(data.get("transcription"), dict) else {}
    )
    auth_raw = data.get("auth") if isinstance(data.get("auth"), dict) else {}
    backup_raw = data.get("backup") if isinstance(data.get("backup"), dict) else {}
    push_raw = data.get("push") if isinstance(data.get("push"), dict) else {}
    dev_raw = data.get("dev") if isinstance(data.get("dev"), dict) else {}

    host = str(os.environ.get("SMRUTHI_HOST") or server_raw.get("host") or "127.0.0.1")
    port = int(os.environ.get("SMRUTHI_PORT") or server_raw.get("port") or 9170)
    raw_origins = server_raw.get("cors_origins")
    cors_origins = (
        tuple(str(o) for o in raw_origins if str(o).strip())
        if isinstance(raw_origins, list) and raw_origins
        else DEFAULT_CORS_ORIGINS
    )

    db_raw = os.environ.get("SMRUTHI_DB_PATH") or storage_raw.get("db_path") or "data/smruthi_core.db"
    media_raw = os.environ.get("SMRUTHI_MEDIA_DIR") or storage_raw.get("media_dir") or "data/media"
    max_upload_mb = int(
        os.environ.get("SMRUTHI_MAX_UPLOAD_MB") or storage_raw.get("max_upload_mb") or 25
    )
    db_path = _resolve_path(db_raw, base_dir)
    media_dir = _resolve_path(media_raw, base_dir)

    tx_backend = str(
        os.environ.get("SMRUTHI_TRANSCRIPTION_BACKEND")
        or transcription_raw.get("backend")
        or "stub"
    )
    tx_model = str(
        os.environ.get("SMRUTHI_TRANSCRIPTION_MODEL")
        or transcription_raw.get("model")
        or "base"
    )
    raw_lang = os.environ.get("SMRUTHI_TRANSCRIPTION_LANGUAGE")
    if raw_lang is None:
        raw_lang = transcription_raw.get("language")
    tx_language = str(raw_lang).strip() if raw_lang else None

    auth_env = os.environ.get("SMRUTHI_AUTH_ENABLED")
    if auth_env is not None:
        auth_enabled = _parse_bool(auth_env)
    elif "enabled" in auth_raw:
        auth_enabled = bool(auth_raw["enabled"])
    else:
        auth_enabled = False
    session_hours = max(
        1, int(os.environ.get("SMRUTHI_SESSION_HOURS") or auth_raw.get("session_hours") or 8)
    )

    backup_raw_dir = os.environ.get("SMRUTHI_BACKUP_DIR") or backup_raw.get("dir") or "data/backups"
    backup_dir = _resolve_path(backup_raw_dir, base_dir)
    age_recipient_raw = os.environ.get("SMRUTHI_AGE_RECIPIENT")
    if age_recipient_raw is None:
        age_recipient_raw = backup_raw.get("age_recipient")
    age_recipient = str(age_recipient_raw).strip() if age_recipient_raw else None

    seed_env = os.environ.get("SMRUTHI_SEED_STARTER_DATA")
    if seed_env is not None:
        seed_starter_data = _parse_bool(seed_env)
    elif "seed_starter_data" in dev_raw:
        seed_starter_data = bool(dev_raw["seed_starter_data"])
    else:
        seed_starter_data = True

    vapid_public = os.environ.get("SMRUTHI_VAPID_PUBLIC_KEY") or push_raw.get("vapid_public_key")
    vapid_private = os.environ.get("SMRUTHI_VAPID_PRIVATE_KEY") or push_raw.get("vapid_private_key")
    vapid_subject = str(
        os.environ.get("SMRUTHI_VAPID_SUBJECT")
        or push_raw.get("vapid_subject")
        or "mailto:owner@smruthi.local"
    )

    return AppConfig(
        geocoding_url=str(os.environ.get("SMRUTHI_GEOCODING_URL") or data.get("geocoding_url") or "https://nominatim.openstreetmap.org/search"),
        server=ServerSettings(host=host, port=port, cors_origins=cors_origins),
        storage=StorageSettings(
            db_path=db_path, media_dir=media_dir, max_upload_mb=max_upload_mb
        ),
        transcription=TranscriptionSettings(
            backend=tx_backend, model=tx_model, language=tx_language
        ),
        auth=AuthSettings(enabled=auth_enabled, session_hours=session_hours),
        backup=BackupSettings(dir=backup_dir, age_recipient=age_recipient),
        push=PushSettings(
            vapid_public_key=str(vapid_public).strip() if vapid_public else None,
            vapid_private_key=str(vapid_private).strip() if vapid_private else None,
            vapid_subject=vapid_subject,
        ),
        dev=DevSettings(seed_starter_data=seed_starter_data),
    )
