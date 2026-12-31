"""Ports used by the system lifecycle service."""

from __future__ import annotations

import subprocess
from typing import Protocol, Sequence


class CommandRunner(Protocol):
    """Run a bounded host command used to schedule the restart."""

    def __call__(self, args: Sequence[str], **kwargs: object) -> subprocess.CompletedProcess[str]: ...
