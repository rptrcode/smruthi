"""HTTP response contracts for backend process lifecycle state."""

from pydantic import BaseModel


class BackendStatusOut(BaseModel):
    """Report whether source drift can be handled by restarting this service."""

    restart_required: bool
    restart_supported: bool
