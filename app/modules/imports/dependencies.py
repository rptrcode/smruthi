"""Concrete adapters for the host-side import service."""

from pathlib import Path

from app.modules.imports.repository import DiariumSqliteRepository
from app.modules.imports.service import (
    DiariumImportService,
    DiariumMediaImportService,
    DiariumTagImportService,
)
from app.modules.journal import (
    apply_imported_entry_tags,
    create_entry,
    get_entry,
    list_tags,
    upsert_tag_definition,
)
from app.modules.journal.models import JournalEntry, JournalTag, JournalTagKind
from app.modules.journal.schemas import JournalEntryCreate
from app.modules.media import get_imported_attachment, import_attachment


class JournalModuleGateway:
    """Call Journal public functions without reaching into its persistence layer."""

    def get_entry(self, database_path: Path, entry_id: str) -> JournalEntry | None:
        return get_entry(database_path, entry_id)

    def create_entry(self, database_path: Path, payload: JournalEntryCreate) -> JournalEntry:
        return create_entry(database_path, payload)


def diarium_import_service() -> DiariumImportService:
    return DiariumImportService(DiariumSqliteRepository(), JournalModuleGateway())


class MediaModuleGateway:
    """Call Media's public import contract without reaching into its persistence layer."""

    def get_attachment_by_client_ref(self, database_path: Path, client_ref: str):
        return get_imported_attachment(database_path, client_ref)

    def import_attachment(self, **kwargs):
        return import_attachment(**kwargs)


def diarium_media_import_service() -> DiariumMediaImportService:
    return DiariumMediaImportService(
        DiariumSqliteRepository(), JournalModuleGateway(), MediaModuleGateway()
    )


class JournalTagModuleGateway:
    """Call Journal's public tag and tracker contracts."""

    def list_tags(self, database_path: Path) -> list[JournalTag]:
        return list_tags(database_path)

    def upsert_tag_definition(
        self,
        database_path: Path,
        *,
        tag_id: str,
        name: str,
        kind: JournalTagKind,
        color: str | None,
    ) -> JournalTag:
        return upsert_tag_definition(
            database_path,
            tag_id=tag_id,
            name=name,
            kind=kind,
            color=color,
        )

    def apply_imported_entry_tags(
        self,
        database_path: Path,
        entry_id: str,
        *,
        tag_names: list[str],
        tracker_values: dict[str, str],
    ) -> JournalEntry | None:
        return apply_imported_entry_tags(
            database_path,
            entry_id,
            tag_names=tag_names,
            tracker_values=tracker_values,
        )


def diarium_tag_import_service() -> DiariumTagImportService:
    return DiariumTagImportService(
        DiariumSqliteRepository(), JournalModuleGateway(), JournalTagModuleGateway()
    )
