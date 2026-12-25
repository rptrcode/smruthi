"""Journal feature module public exports."""

from app.modules.journal.repository import initialize_schema
from app.modules.journal.router import router

__all__ = ["initialize_schema", "router"]
