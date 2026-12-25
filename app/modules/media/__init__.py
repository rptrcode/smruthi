"""Media attachments and voice-notes feature module public exports."""

from app.modules.media.repository import initialize_schema
from app.modules.media.router import router

__all__ = ["initialize_schema", "router"]
