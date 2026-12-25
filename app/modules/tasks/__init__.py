"""Tasks feature module public exports."""

from app.modules.tasks.repository import initialize_schema
from app.modules.tasks.router import router

__all__ = ["initialize_schema", "router"]
