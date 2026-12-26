"""FastAPI dependency wiring for Universal Search."""

from __future__ import annotations

from pathlib import Path

from fastapi import Request

from app.modules.search.repository import SqliteSearchRepository
from app.modules.search.service import SearchService


def get_search_service(request: Request) -> SearchService:
    db_path: Path = request.app.state.database_path
    return SearchService(SqliteSearchRepository(db_path))
