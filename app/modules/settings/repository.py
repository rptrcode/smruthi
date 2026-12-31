"""YAML persistence for owner-configurable application preferences."""

from __future__ import annotations

import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from threading import RLock
from typing import Any

import yaml

DEFAULT_SETTINGS_PATH = Path(__file__).resolve().parents[3] / "config" / "app-settings.defaults.yaml"
_WRITE_LOCK = RLock()


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def _read_mapping(path: Path, *, optional: bool = False) -> dict[str, Any]:
    if optional and not path.exists():
        return {}
    loaded = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(loaded, dict):
        raise ValueError(f"Settings YAML must contain a mapping: {path}")
    return loaded


class YamlSettingsRepository:
    """Store user overrides atomically and merge them over tracked YAML defaults."""

    def __init__(self, path: Path, defaults_path: Path = DEFAULT_SETTINGS_PATH) -> None:
        self._path = path
        self._defaults_path = defaults_path

    def get_all(self) -> tuple[dict[str, Any], str | None]:
        with _WRITE_LOCK:
            defaults = _read_mapping(self._defaults_path)
            stored = _read_mapping(self._path, optional=True)
            updated_at = stored.pop("updated_at", None)
            return {**defaults, **stored}, str(updated_at) if updated_at else None

    def upsert_many(self, values: dict[str, Any]) -> tuple[dict[str, Any], str | None]:
        with _WRITE_LOCK:
            stored = _read_mapping(self._path, optional=True)
            stored.pop("updated_at", None)
            stored.update(values)
            updated_at = _utc_now_iso()
            stored["updated_at"] = updated_at
            self._write_atomically(stored)
            defaults = _read_mapping(self._defaults_path)
            return {**defaults, **{key: value for key, value in stored.items() if key != "updated_at"}}, updated_at

    def clear_all(self) -> None:
        with _WRITE_LOCK:
            self._path.unlink(missing_ok=True)

    def _write_atomically(self, values: dict[str, Any]) -> None:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        temp_path: Path | None = None
        try:
            with tempfile.NamedTemporaryFile(
                mode="w",
                encoding="utf-8",
                dir=self._path.parent,
                prefix=f".{self._path.name}.",
                suffix=".tmp",
                delete=False,
            ) as handle:
                temp_path = Path(handle.name)
                yaml.safe_dump(values, handle, allow_unicode=True, sort_keys=False)
                handle.flush()
                os.fsync(handle.fileno())
            os.chmod(temp_path, 0o600)
            os.replace(temp_path, self._path)
        finally:
            if temp_path is not None and temp_path.exists():
                temp_path.unlink()
