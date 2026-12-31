"""Persistence contracts consumed by the settings service."""

from __future__ import annotations

from typing import Any, Protocol


class SettingsRepository(Protocol):
    """Read and update owner preferences without exposing storage details."""

    def get_all(self) -> tuple[dict[str, Any], str | None]: ...
    def upsert_many(self, values: dict[str, Any]) -> tuple[dict[str, Any], str | None]: ...
    def clear_all(self) -> None: ...
