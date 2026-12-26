"""Business logic for journal operations."""

from __future__ import annotations

from app.core.exceptions import ConflictError, NotFoundError
from app.modules.journal.models import (
    EntryLocation,
    JournalBook,
    JournalEntry,
    MediaAttachment,
)
from app.modules.journal.repository import JournalRepositoryProtocol
from app.modules.journal.schemas import JournalEntryCreate, JournalEntryUpdate


class JournalService:
    def __init__(self, repository: JournalRepositoryProtocol) -> None:
        self._repo = repository

    def list_books(self) -> list[JournalBook]:
        return self._repo.list_books()

    def list_entries(
        self,
        *,
        book_id: str | None = None,
        query: str | None = None,
        media_type: str | None = None,
    ) -> list[JournalEntry]:
        return self._repo.list_entries(book_id=book_id, query=query, media_type=media_type)

    def get_entry(self, entry_id: str) -> JournalEntry:
        entry = self._repo.get_entry(entry_id)
        if entry is None:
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
        entry = JournalEntry(
            id=payload.id or "",
            journal_id=book_id,
            title=title or body[:48],
            body=body or title,
            entry_date=payload.entry_date,
            time_label=payload.time_label.strip() or "12:00 PM IST",
            tags=tags,
            media=media,
            location=location,
        )
        return self._repo.create_entry(entry)

    def update_entry(self, entry_id: str, payload: JournalEntryUpdate) -> JournalEntry:
        existing = self._repo.get_entry(entry_id)
        if existing is None:
            raise NotFoundError(f"Journal entry '{entry_id}' not found")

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

        updated = JournalEntry(
            id=existing.id,
            journal_id=book_id,
            title=raw_title or raw_body[:48],
            body=raw_body or raw_title,
            entry_date=entry_date,
            time_label=time_label,
            tags=tags,
            media=existing.media,
            location=location,
        )
        saved = self._repo.update_entry(updated)
        if saved is None:
            raise NotFoundError(f"Journal entry '{entry_id}' not found")
        return saved

    def delete_entry(self, entry_id: str) -> None:
        if not self._repo.delete_entry(entry_id):
            raise NotFoundError(f"Journal entry '{entry_id}' not found")
