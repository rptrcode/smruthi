"""Concrete adapters for the host-side import service."""

from pathlib import Path

from app.modules.imports.repository import DiariumSqliteRepository
from app.modules.imports.service import DiariumImportService
from app.modules.journal import create_entry, get_entry
from app.modules.journal.models import JournalEntry
from app.modules.journal.schemas import JournalEntryCreate


class JournalModuleGateway:
    """Call Journal public functions without reaching into its persistence layer."""

    def get_entry(self, database_path: Path, entry_id: str) -> JournalEntry | None:
        return get_entry(database_path, entry_id)

    def create_entry(self, database_path: Path, payload: JournalEntryCreate) -> JournalEntry:
        return create_entry(database_path, payload)


def diarium_import_service() -> DiariumImportService:
    return DiariumImportService(DiariumSqliteRepository(), JournalModuleGateway())
