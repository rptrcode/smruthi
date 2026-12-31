"""FastAPI dependency wiring for process lifecycle operations."""

from fastapi import Request

from app.modules.system.service import BackendLifecycleService


def get_lifecycle_service(request: Request) -> BackendLifecycleService:
    """Return the lifecycle service initialized for this API process."""
    return request.app.state.backend_lifecycle
