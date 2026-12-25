"""FastAPI dependency wiring for Unified Records."""

from __future__ import annotations

from pathlib import Path

from fastapi import Request

from app.modules.records.repository import SqliteRecordsRepository
from app.modules.records.service import RecordsService


def get_records_service(request: Request) -> RecordsService:
    db_path: Path = request.app.state.database_path
    return RecordsService(SqliteRecordsRepository(db_path))
