"""System lifecycle module public contract."""

from app.modules.system.router import router
from app.modules.system.service import BackendLifecycleService

__all__ = ["BackendLifecycleService", "router"]
