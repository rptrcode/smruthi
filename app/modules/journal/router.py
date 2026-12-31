"""Thin FastAPI router for journal books and entries."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, Response, status

from app.modules.journal.dependencies import get_journal_service, get_city_search_service
from app.modules.journal.city_search import CitySearchService
from app.modules.journal.geocoding import NominatimCitySearch
from app.modules.journal.models import EntryStatus, JournalEntry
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


@router.get("/cities", response_model=list[EntryLocationSchema])
def search_cities(q: Annotated[str, Query(min_length=2, max_length=160)],
                  service: Annotated[CitySearchService, Depends(get_city_search_service)]) -> list[EntryLocationSchema]:
    """Find cities for an explicit Journal location selection."""
    return [EntryLocationSchema(place_name=item.place_name, region=item.region,
                                latitude=item.latitude, longitude=item.longitude) for item in service.search(q)]


@router.get("/reverse-geocode", response_model=EntryLocationSchema)
def reverse_geocode_location(
    request: Request,
    lat: Annotated[float, Query(ge=-90.0, le=90.0)],
    lon: Annotated[float, Query(ge=-180.0, le=180.0)],
) -> EntryLocationSchema:
    """Resolve browser geolocation coordinates to a city/region."""
    provider = NominatimCitySearch(request.app.state.database_path, request.app.state.config.geocoding_url)
    loc = provider.reverse(lat, lon)
    return EntryLocationSchema(
        place_name=loc.place_name,
        region=loc.region,
        latitude=loc.latitude,
        longitude=loc.longitude,
    )


def _serialize_entry(entry: JournalEntry) -> JournalEntryOut:
    return JournalEntryOut(
        id=entry.id,
        journal_id=entry.journal_id,
        title=entry.title,
        body=entry.body,
        entry_date=entry.entry_date,
        time_label=entry.time_label,
        entry_at_utc=entry.entry_at_utc,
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
        trashed_at_ms=entry.trashed_at_ms,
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
    entry_status: Annotated[EntryStatus, Query(alias="status")] = "active",
    service: JournalService = Depends(get_journal_service),
) -> list[JournalEntryOut]:
    entries = service.list_entries(book_id=book_id, query=q, media_type=media_type, status=entry_status)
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
    """Move the entry to Trash."""
    service.trash_entry(entry_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/entries/{entry_id}/restore", status_code=status.HTTP_204_NO_CONTENT)
def restore_entry(
    entry_id: str,
    service: JournalService = Depends(get_journal_service),
) -> Response:
    """Restore the entry with its original ID and attachments."""
    service.restore_entry(entry_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
