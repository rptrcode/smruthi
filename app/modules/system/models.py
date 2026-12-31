"""Domain state for application process lifecycle operations."""

from dataclasses import dataclass


@dataclass(frozen=True)
class BackendStatus:
    """Expose whether source changes need a running API restart."""

    restart_required: bool
    restart_supported: bool
