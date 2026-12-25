"""Book & Reading Tracker feature module."""

from app.modules.books.repository import initialize_schema
from app.modules.books.router import router

__all__ = ["initialize_schema", "router"]
