"""Ports used by import orchestration."""

from pathlib import Path
from typing import Protocol

from app.modules.imports.models import DiariumEntry
from app.modules.journal.models import JournalEntry
from app.modules.journal.schemas import JournalEntryCreate


class DiariumEntryReader(Protocol):
    def read_entries(self, source_path: Path) -> list[DiariumEntry]: ...


class JournalEntryGateway(Protocol):
    def get_entry(self, database_path: Path, entry_id: str) -> JournalEntry | None: ...
    def create_entry(self, database_path: Path, payload: JournalEntryCreate) -> JournalEntry: ...
