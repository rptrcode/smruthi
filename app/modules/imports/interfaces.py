"""Ports used by import orchestration."""

from collections.abc import Iterator
from pathlib import Path
from typing import Protocol

from app.modules.imports.models import DiariumEntry, DiariumMedia
from app.modules.journal.models import JournalEntry
from app.modules.journal.schemas import JournalEntryCreate


class DiariumEntryReader(Protocol):
    def read_entries(self, source_path: Path) -> list[DiariumEntry]: ...

    def iter_media(self, source_path: Path) -> Iterator[DiariumMedia]: ...


class JournalEntryGateway(Protocol):
    def get_entry(self, database_path: Path, entry_id: str) -> JournalEntry | None: ...
    def create_entry(self, database_path: Path, payload: JournalEntryCreate) -> JournalEntry: ...


class MediaAttachmentGateway(Protocol):
    def get_attachment_by_client_ref(self, database_path: Path, client_ref: str) -> object | None: ...

    def import_attachment(
        self,
        *,
        database_path: Path,
        media_dir: Path,
        source_ref: str,
        entity_id: str,
        filename: str,
        content_type: str,
        data: bytes,
        display_order: int,
    ) -> object: ...
