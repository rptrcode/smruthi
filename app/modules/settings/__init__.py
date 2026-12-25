"""Settings feature module public exports."""

from app.modules.settings.repository import initialize_schema
from app.modules.settings.router import router

__all__ = ["initialize_schema", "router"]
