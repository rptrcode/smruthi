"""Thin FastAPI router for journal books and entries."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Response, status

from app.modules.journal.dependencies import get_journal_service
from app.modules.journal.models import JournalEntry
from app.modules.journal.schemas import (
    EntryLocationSchema,
    JournalBookOut,
    JournalEntryCreate,
    JournalEntryOut,
    JournalEntryUpdate,
    MediaAttachmentOut,
)
from app.modules.journal.service import JournalService

router = APIRouter(prefix="/api/journal", tags=["journal"])


def _serialize_entry(entry: JournalEntry) -> JournalEntryOut:
    return JournalEntryOut(
        id=entry.id,
        journal_id=entry.journal_id,
        title=entry.title,
        body=entry.body,
        entry_date=entry.entry_date,
        time_label=entry.time_label,
        tags=entry.tags,
        media=[
            MediaAttachmentOut(
                id=m.id,
                type=m.type,  # type: ignore[arg-type]
                caption=m.caption,
                artwork=m.artwork,
                duration_or_size=m.duration_or_size,
            )
            for m in entry.media
        ],
        location=(
            EntryLocationSchema(
                place_name=entry.location.place_name,
                region=entry.location.region,
                latitude=entry.location.latitude,
                longitude=entry.location.longitude,
            )
            if entry.location
            else None
        ),
    )


@router.get("/books", response_model=list[JournalBookOut])
def list_books(service: JournalService = Depends(get_journal_service)) -> list[JournalBookOut]:
    return [JournalBookOut(id=b.id, name=b.name, subtitle=b.subtitle) for b in service.list_books()]


@router.get("/entries", response_model=list[JournalEntryOut])
def list_entries(
    book_id: str | None = Query(default=None),
    q: str | None = Query(default=None),
    media_type: str | None = Query(default=None),
    service: JournalService = Depends(get_journal_service),
) -> list[JournalEntryOut]:
    entries = service.list_entries(book_id=book_id, query=q, media_type=media_type)
    return [_serialize_entry(e) for e in entries]


@router.get("/entries/{entry_id}", response_model=JournalEntryOut)
def get_entry(
    entry_id: str,
    service: JournalService = Depends(get_journal_service),
) -> JournalEntryOut:
    return _serialize_entry(service.get_entry(entry_id))


@router.post("/entries", response_model=JournalEntryOut, status_code=status.HTTP_201_CREATED)
def create_entry(
    payload: JournalEntryCreate,
    service: JournalService = Depends(get_journal_service),
) -> JournalEntryOut:
    return _serialize_entry(service.create_entry(payload))


@router.put("/entries/{entry_id}", response_model=JournalEntryOut)
def update_entry(
    entry_id: str,
    payload: JournalEntryUpdate,
    service: JournalService = Depends(get_journal_service),
) -> JournalEntryOut:
    return _serialize_entry(service.update_entry(entry_id, payload))


@router.delete("/entries/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_entry(
    entry_id: str,
    service: JournalService = Depends(get_journal_service),
) -> Response:
    service.delete_entry(entry_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
