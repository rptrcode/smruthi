"""FastAPI dependency wiring for the journal module."""

from __future__ import annotations

from fastapi import Request

from app.modules.journal.repository import SqliteJournalRepository
from app.modules.journal.service import JournalService


def get_journal_service(request: Request) -> JournalService:
    repository = SqliteJournalRepository(request.app.state.database_path)
    return JournalService(repository)
