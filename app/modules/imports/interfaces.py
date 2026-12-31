"""Ports used by import orchestration."""

from collections.abc import Iterator
from pathlib import Path
from typing import Protocol

from app.modules.imports.models import DiariumEntry, DiariumEntryTag, DiariumMedia, DiariumTag
from app.modules.journal.models import JournalEntry
from app.modules.journal.models import JournalTag, JournalTagKind
from app.modules.journal.schemas import JournalEntryCreate


class DiariumEntryReader(Protocol):
    def read_entries(self, source_path: Path) -> list[DiariumEntry]: ...

    def iter_media(self, source_path: Path) -> Iterator[DiariumMedia]: ...

    def read_tags(self, source_path: Path) -> list[DiariumTag]: ...

    def iter_entry_tags(self, source_path: Path) -> Iterator[DiariumEntryTag]: ...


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


class JournalTagGateway(Protocol):
    def list_tags(self, database_path: Path) -> list[JournalTag]: ...

    def upsert_tag_definition(
        self,
        database_path: Path,
        *,
        tag_id: str,
        name: str,
        kind: JournalTagKind,
        color: str | None,
    ) -> JournalTag: ...

    def apply_imported_entry_tags(
        self,
        database_path: Path,
        entry_id: str,
        *,
        tag_names: list[str],
        tracker_values: dict[str, str],
    ) -> JournalEntry | None: ...
