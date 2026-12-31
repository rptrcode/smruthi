"""Public contract for storing attachments created by host-side import adapters."""

from __future__ import annotations

import hashlib
from pathlib import Path

from app.modules.media.models import StoredAttachment
from app.modules.media.repository import SqliteMediaRepository, initialize_schema
from app.modules.media.storage import LocalMediaStorage


def get_imported_attachment(database_path: Path, client_ref: str) -> StoredAttachment | None:
    """Look up an attachment by an import adapter's stable reference."""
    initialize_schema(database_path)
    return SqliteMediaRepository(database_path).get_attachment_by_client_ref(client_ref)


def import_attachment(
    *,
    database_path: Path,
    media_dir: Path,
    source_ref: str,
    entity_id: str,
    filename: str,
    content_type: str,
    data: bytes,
    display_order: int,
) -> StoredAttachment:
    """Persist an imported Journal attachment idempotently through Media ownership."""
    initialize_schema(database_path)
    repository = SqliteMediaRepository(database_path)
    client_ref = f"import:{source_ref}"
    existing = repository.get_attachment_by_client_ref(client_ref)
    if existing is not None:
        return existing
    attachment_id = f"att-import-{hashlib.sha256(source_ref.encode()).hexdigest()[:20]}"
    storage = LocalMediaStorage(media_dir)
    stored_path, size_bytes = storage.save_bytes(
        subdir="attachments",
        file_id=attachment_id,
        original_filename=filename,
        data=data,
    )
    try:
        return repository.create_attachment(
            attachment_id=attachment_id,
            entity_type="journal_entry",
            entity_id=entity_id,
            media_type="PHOTO",
            original_filename=filename,
            content_type=content_type,
            stored_path=stored_path,
            size_bytes=size_bytes,
            caption="",
            client_ref=client_ref,
            display_order=display_order,
        )
    except Exception:
        storage.delete_file(stored_path)
        raise
