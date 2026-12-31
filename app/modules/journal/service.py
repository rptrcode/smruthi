"""Business logic for journal operations."""

from __future__ import annotations

import re
import math
from dataclasses import replace
from datetime import datetime, timezone

from app.core.exceptions import ConflictError, NotFoundError
from app.modules.journal.interfaces import JournalRepositoryProtocol
from app.modules.journal.models import (
    EntryLocation,
    EntryStatus,
    JournalBook,
    JournalEntry,
    MediaAttachment,
)
from app.modules.journal.schemas import JournalEntryCreate, JournalEntryUpdate


class JournalService:
    """Manage journal entries and their lifecycle."""

    def __init__(self, repository: JournalRepositoryProtocol) -> None:
        self._repo = repository

    def list_books(self) -> list[JournalBook]:
        return self._repo.list_books()

    def apply_photo_location(self, entry_id: str, latitude: float, longitude: float) -> bool:
        """Set an active entry's location from photo GPS without altering its date/time."""
        if not math.isfinite(latitude) or not math.isfinite(longitude) or abs(latitude) > 90 or abs(longitude) > 180:
            raise ConflictError("Invalid photo coordinates")
        entry = self._repo.get_entry(entry_id)
        if entry is None or entry.trashed_at_ms is not None:
            return False
        if entry.location and (entry.location.latitude, entry.location.longitude) == (latitude, longitude):
            return False
        location = EntryLocation(f"{latitude:.6f}, {longitude:.6f}", "", latitude, longitude)
        if self._repo.update_entry(replace(entry, location=location)) is None:
            raise NotFoundError(f"Journal entry '{entry_id}' not found")
        return True

    def list_entries(
        self,
        *,
        book_id: str | None = None,
        query: str | None = None,
        media_type: str | None = None,
        status: EntryStatus = "active",
    ) -> list[JournalEntry]:
        return self._repo.list_entries(book_id=book_id, query=query, media_type=media_type, status=status)

    def get_entry(self, entry_id: str) -> JournalEntry:
        entry = self._repo.get_entry(entry_id)
        if entry is None or entry.trashed_at_ms is not None:
            raise NotFoundError(f"Journal entry '{entry_id}' not found")
        return entry

    def create_entry(self, payload: JournalEntryCreate) -> JournalEntry:
        if payload.id:
            existing = self._repo.get_entry(payload.id)
            if existing is not None:
                return existing

        title = payload.title.strip()
        body = payload.body.strip()
        if not title and not body:
            raise ConflictError("Either title or body must be non-empty")

        book_id = payload.journal_id if payload.journal_id != "all" else "daily"
        if not self._repo.book_exists(book_id):
            raise NotFoundError(f"Journal book '{book_id}' not found")

        tags = [t.strip() for t in payload.tags if t.strip()]
        location = (
            EntryLocation(
                place_name=payload.location.place_name.strip(),
                region=payload.location.region.strip(),
                latitude=payload.location.latitude,
                longitude=payload.location.longitude,
            )
            if payload.location
            else None
        )
        if location is not None:
            tags = _with_city_tag(tags, location.place_name)
        media = [
            MediaAttachment(
                id="",
                type=m.type,
                caption=m.caption.strip(),
                artwork=m.artwork,
                duration_or_size=m.duration_or_size,
            )
            for m in payload.media
        ]
        canonical_timestamp = payload.entry_at_utc
        if canonical_timestamp:
            canonical_dt = datetime.fromisoformat(canonical_timestamp.replace("Z", "+00:00")).astimezone(timezone.utc)
            entry_date = canonical_dt.date().isoformat()
            time_label = canonical_dt.strftime("%H:%M:%S")
        else:
            entry_date = payload.entry_date
            time_label = payload.time_label.strip() or "12:00 PM IST"
        entry = JournalEntry(
            id=payload.id or "",
            journal_id=book_id,
            title=title or body[:48],
            body=body,
            entry_date=entry_date,
            time_label=time_label,
            entry_at_utc=canonical_timestamp,
            tags=tags,
            media=media,
            location=location,
        )
        return self._repo.create_entry(entry)

    def update_entry(self, entry_id: str, payload: JournalEntryUpdate) -> JournalEntry:
        existing = self.get_entry(entry_id)

        fields_set = payload.model_fields_set

        if "journal_id" in fields_set and payload.journal_id is not None:
            book_id = payload.journal_id if payload.journal_id != "all" else "daily"
            if not self._repo.book_exists(book_id):
                raise NotFoundError(f"Journal book '{book_id}' not found")
        else:
            book_id = existing.journal_id

        raw_title = payload.title.strip() if "title" in fields_set and payload.title is not None else existing.title
        raw_body = payload.body.strip() if "body" in fields_set and payload.body is not None else existing.body
        if not raw_title and not raw_body:
            raise ConflictError("Either title or body must be non-empty")

        entry_at_utc = (
            payload.entry_at_utc
            if "entry_at_utc" in fields_set
            else existing.entry_at_utc
        )
        if entry_at_utc:
            canonical_dt = datetime.fromisoformat(entry_at_utc.replace("Z", "+00:00")).astimezone(timezone.utc)
            entry_date = canonical_dt.date().isoformat()
            time_label = canonical_dt.strftime("%H:%M:%S")
        else:
            entry_date = (
                payload.entry_date
                if "entry_date" in fields_set and payload.entry_date is not None
                else existing.entry_date
            )
            time_label = (
                payload.time_label.strip() or existing.time_label
                if "time_label" in fields_set and payload.time_label is not None
                else existing.time_label
            )
        tags = (
            [t.strip() for t in payload.tags if t.strip()]
            if "tags" in fields_set and payload.tags is not None
            else existing.tags
        )
        if "location" in fields_set:
            location = (
                EntryLocation(
                    place_name=payload.location.place_name.strip(),
                    region=payload.location.region.strip(),
                    latitude=payload.location.latitude,
                    longitude=payload.location.longitude,
                )
                if payload.location is not None
                else None
            )
        else:
            location = existing.location

        if "location" in fields_set and location is not None:
            tags = _with_city_tag(tags, location.place_name)

        updated = JournalEntry(
            id=existing.id,
            journal_id=book_id,
            title=raw_title or raw_body[:48],
            body=raw_body,
            entry_date=entry_date,
            time_label=time_label,
            entry_at_utc=entry_at_utc,
            tags=tags,
            media=existing.media,
            location=location,
        )
        saved = self._repo.update_entry(updated)
        if saved is None:
            raise NotFoundError(f"Journal entry '{entry_id}' not found")
        return saved

    def trash_entry(self, entry_id: str) -> None:
        """Move an entry to Trash while preserving its contents and links."""
        if not self._repo.trash_entry(entry_id):
            raise NotFoundError(f"Journal entry '{entry_id}' not found")

    def restore_entry(self, entry_id: str) -> None:
        """Return a trashed entry to the active journal."""
        if not self._repo.restore_entry(entry_id):
            raise NotFoundError(f"Journal entry '{entry_id}' not found")


def _with_city_tag(tags: list[str], place_name: str) -> list[str]:
    def normalize(value: str) -> str:
        return re.sub(r"[\s-]+", "-", value.strip().lstrip("#").lower()).strip("-")

    # A named place can include a neighborhood prefix. Coordinate-only labels
    # have no city to tag.
    city = normalize(place_name.rsplit(",", 1)[-1])
    if not any(character.isalpha() for character in city):
        return tags

    result: list[str] = []
    for tag in tags:
        if normalize(tag) != city:
            result.append(tag)
        elif city not in result:
            result.append(city)
    if city not in result:
        result.append(city)
    return result
