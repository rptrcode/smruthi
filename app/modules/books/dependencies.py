"""FastAPI dependency wiring for Book & Reading Tracker."""

from __future__ import annotations

from pathlib import Path

from fastapi import Request

from app.modules.books.repository import SqliteBooksRepository
from app.modules.books.service import BooksService


def get_books_service(request: Request) -> BooksService:
    db_path: Path = request.app.state.database_path
    return BooksService(SqliteBooksRepository(db_path))
