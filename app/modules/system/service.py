"""Detect backend source drift and schedule a managed API restart."""

from __future__ import annotations

import hashlib
import os
from pathlib import Path
import shutil
import subprocess
from threading import Lock

from app.core.exceptions import ConflictError, ExternalServiceError
from app.modules.system.interfaces import CommandRunner
from app.modules.system.models import BackendStatus


def _source_fingerprint(source_root: Path) -> str:
    digest = hashlib.sha256()
    for source_file in sorted((source_root / "app").rglob("*.py")):
        relative_path = source_file.relative_to(source_root).as_posix()
        digest.update(relative_path.encode("utf-8"))
        digest.update(b"\0")
        digest.update(source_file.read_bytes())
        digest.update(b"\0")
    return digest.hexdigest()


class BackendLifecycleService:
    """Track loaded backend source and request a delayed systemd restart."""

    def __init__(
        self,
        source_root: Path,
        *,
        restart_enabled: bool | None = None,
        command_runner: CommandRunner = subprocess.run,
    ) -> None:
        self._source_root = source_root
        self._loaded_fingerprint = _source_fingerprint(source_root)
        self._restart_enabled = (
            os.environ.get("SMRUTHI_SERVICE_RESTART_ENABLED", "false").lower() == "true"
            if restart_enabled is None
            else restart_enabled
        )
        self._command_runner = command_runner
        self._restart_lock = Lock()
        self._restart_scheduled = False

    def status(self) -> BackendStatus:
        """Compare current Python files with the source loaded at startup."""
        return BackendStatus(
            restart_required=_source_fingerprint(self._source_root) != self._loaded_fingerprint,
            restart_supported=self._restart_enabled,
        )

    def schedule_restart(self) -> None:
        """Ask the user systemd manager to restart the configured API unit."""
        with self._restart_lock:
            if self._restart_scheduled:
                return
            if not self._restart_enabled:
                raise ExternalServiceError("Service restart is unavailable for this deployment")
            if not self.status().restart_required:
                raise ConflictError("The running backend already matches the files on disk")

            systemd_run = shutil.which("systemd-run")
            systemctl = shutil.which("systemctl")
            if not systemd_run or not systemctl:
                raise ExternalServiceError("systemd user service controls are unavailable")

            command = [
                systemd_run,
                "--user",
                "--collect",
                "--unit=smruthi-api-restart",
                "--on-active=3s",
                systemctl,
                "--user",
                "restart",
                "smruthi-api.service",
            ]
            try:
                self._command_runner(command, check=True, capture_output=True, text=True, timeout=10)
            except (OSError, subprocess.SubprocessError) as error:
                raise ExternalServiceError("Could not schedule the API service restart") from error
            self._restart_scheduled = True
