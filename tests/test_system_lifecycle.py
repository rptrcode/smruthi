"""Tests for backend source drift and safe service restart scheduling."""

from __future__ import annotations

import subprocess
from pathlib import Path

import pytest

from fastapi import Response

from app.core.exceptions import AuthenticationError, ConflictError, ExternalServiceError
from app.modules.system.router import restart_backend
from app.modules.system.service import BackendLifecycleService


def test_backend_status_tracks_python_source_changes(tmp_path: Path) -> None:
    source = tmp_path / "app" / "modules" / "example.py"
    source.parent.mkdir(parents=True)
    source.write_text("VALUE = 1\n", encoding="utf-8")
    service = BackendLifecycleService(tmp_path, restart_enabled=True)

    assert service.status().restart_required is False
    source.write_text("VALUE = 2\n", encoding="utf-8")
    assert service.status().restart_required is True


def test_schedule_restart_uses_fixed_delayed_user_unit(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    source = tmp_path / "app" / "main.py"
    source.parent.mkdir(parents=True)
    source.write_text("VALUE = 1\n", encoding="utf-8")
    calls: list[tuple[list[str], dict[str, object]]] = []

    def runner(args: list[str], **kwargs: object) -> subprocess.CompletedProcess[str]:
        calls.append((args, kwargs))
        return subprocess.CompletedProcess(args, 0, "", "")

    monkeypatch.setattr("app.modules.system.service.shutil.which", lambda name: f"/usr/bin/{name}")
    service = BackendLifecycleService(tmp_path, restart_enabled=True, command_runner=runner)
    source.write_text("VALUE = 2\n", encoding="utf-8")

    service.schedule_restart()
    service.schedule_restart()

    assert len(calls) == 1
    assert calls[0][0] == [
        "/usr/bin/systemd-run",
        "--user",
        "--collect",
        "--unit=smruthi-api-restart",
        "--on-active=3s",
        "/usr/bin/systemctl",
        "--user",
        "restart",
        "smruthi-api.service",
    ]
    assert calls[0][1]["timeout"] == 10


def test_restart_requires_enabled_service_and_source_drift(tmp_path: Path) -> None:
    source = tmp_path / "app" / "main.py"
    source.parent.mkdir(parents=True)
    source.write_text("VALUE = 1\n", encoding="utf-8")

    with pytest.raises(ExternalServiceError):
        BackendLifecycleService(tmp_path, restart_enabled=False).schedule_restart()

    with pytest.raises(ConflictError):
        BackendLifecycleService(tmp_path, restart_enabled=True).schedule_restart()


def test_restart_route_authorizes_before_scheduling() -> None:
    class AuthStub:
        def authorize(self, token: str) -> None:
            if token != "valid-owner-token":
                raise AuthenticationError("Valid owner session required")

    class ServiceStub:
        scheduled = False

        def schedule_restart(self) -> None:
            self.scheduled = True

    service = ServiceStub()
    with pytest.raises(AuthenticationError):
        restart_backend(AuthStub(), "invalid-token", Response(), service)  # type: ignore[arg-type]
    assert service.scheduled is False

    response = Response()
    result = restart_backend(AuthStub(), "valid-owner-token", response, service)  # type: ignore[arg-type]
    assert result == {"status": "restart_scheduled"}
    assert service.scheduled is True
    assert response.headers["cache-control"] == "no-store"
