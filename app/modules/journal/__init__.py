"""Journal feature module public exports."""

from pathlib import Path

from app.modules.journal.models import JournalEntry
from app.modules.journal.repository import SqliteJournalRepository, initialize_schema
from app.modules.journal.router import router
from app.modules.journal.service import JournalService
from app.modules.journal.schemas import JournalEntryCreate
from app.modules.journal.dependencies import get_journal_service

__all__ = [
    "initialize_schema",
    "router",
    "search_entries",
    "photo_locations",
    "JournalService",
    "JournalEntryCreate",
    "get_journal_service",
    "get_entry",
    "create_entry",
]


def photo_locations(path: Path) -> JournalService:
    """Provide Journal-owned location updates to the media module."""
    return JournalService(SqliteJournalRepository(path))


def search_entries(path: Path, query: str, limit: int) -> list[JournalEntry]:
    """Find active journal entries for cross-feature search."""
    return SqliteJournalRepository(path).list_entries(query=query, limit=limit)


def get_entry(path: Path, entry_id: str) -> JournalEntry | None:
    """Read one journal entry through the journal module's public contract."""
    return SqliteJournalRepository(path).get_entry(entry_id)


def create_entry(path: Path, payload: JournalEntryCreate) -> JournalEntry:
    """Create a journal entry through the journal module's public contract."""
    return JournalService(SqliteJournalRepository(path)).create_entry(payload)
