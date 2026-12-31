"""Journal feature module public exports."""

from pathlib import Path

from app.modules.journal.models import JournalEntry
from app.modules.journal.models import JournalTag, JournalTagKind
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
    "list_tags",
    "upsert_tag_definition",
    "apply_imported_entry_tags",
    "JournalTag",
    "JournalTagKind",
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


def list_tags(path: Path) -> list[JournalTag]:
    """List reusable Journal tag and tracker definitions."""
    return JournalService(SqliteJournalRepository(path)).list_tags()


def upsert_tag_definition(
    path: Path,
    *,
    tag_id: str,
    name: str,
    kind: JournalTagKind,
    color: str | None,
) -> JournalTag:
    """Import or update a tag definition through the Journal contract."""
    return JournalService(SqliteJournalRepository(path)).upsert_imported_tag(
        tag_id=tag_id,
        name=name,
        kind=kind,
        color=color,
    )


def apply_imported_entry_tags(
    path: Path,
    entry_id: str,
    *,
    tag_names: list[str],
    tracker_values: dict[str, str],
) -> JournalEntry | None:
    """Merge tag labels and tracker values onto an existing Journal entry."""
    return JournalService(SqliteJournalRepository(path)).apply_imported_entry_tags(
        entry_id,
        tag_names=tag_names,
        tracker_values=tracker_values,
    )
