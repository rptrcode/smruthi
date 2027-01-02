"""Book & Reading Tracker feature module."""

from app.modules.books.dependencies import get_books_service
from app.modules.books.repository import initialize_schema
from app.modules.books.router import router
from app.modules.books.service import BooksService

__all__ = ["initialize_schema", "router", "BooksService", "get_books_service"]
