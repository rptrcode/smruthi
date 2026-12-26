"""Business logic for Unified Records (Personal Memory Vault)."""

from __future__ import annotations

from app.core.exceptions import NotFoundError
from app.modules.records.models import RecordItem, RecordsSummary
from app.modules.records.repository import RecordsRepository
from app.modules.records.schemas import RecordCreate, RecordUpdate


class RecordsService:
    def __init__(self, repository: RecordsRepository) -> None:
        self._repo = repository

    def list_records(
        self,
        *,
        record_type: str | None = None,
        status: str | None = None,
        query: str | None = None,
        expiring_within_days: int | None = None,
    ) -> list[RecordItem]:
        return self._repo.list_records(
            record_type=record_type,
            status=status,
            query=query,
            expiring_within_days=expiring_within_days,
        )

    def get_summary(self, *, expiring_within_days: int = 30) -> RecordsSummary:
        return self._repo.get_summary(expiring_within_days=expiring_within_days)

    def get_record(self, record_id: str) -> RecordItem:
        rec = self._repo.get_record(record_id)
        if rec is None:
            raise NotFoundError(f"Record '{record_id}' not found.")
        return rec

    def create_record(self, payload: RecordCreate) -> RecordItem:
        if payload.id:
            existing = self._repo.get_record(payload.id)
            if existing is not None:
                return existing
        tags = list(dict.fromkeys(t.strip() for t in payload.tags if t.strip()))
        record = RecordItem(
            id=payload.id or "",
            record_type=payload.record_type,
            title=payload.title,
            subtitle=payload.subtitle.strip(),
            status=payload.status.strip() or "active",
            location_or_storage=payload.location_or_storage.strip(),
            primary_date=payload.primary_date,
            expiry_or_next_date=payload.expiry_or_next_date,
            rating=payload.rating,
            notes=payload.notes.strip(),
            tags=tags,
            attributes=payload.attributes,
        )
        return self._repo.create_record(record)

    def update_record(self, record_id: str, payload: RecordUpdate) -> RecordItem:
        existing = self.get_record(record_id)
        fields_set = payload.model_fields_set

        tags = (
            list(dict.fromkeys(t.strip() for t in payload.tags if t.strip()))
            if "tags" in fields_set and payload.tags is not None
            else existing.tags
        )
        updated = RecordItem(
            id=existing.id,
            record_type=(
                payload.record_type
                if "record_type" in fields_set and payload.record_type is not None
                else existing.record_type
            ),
            title=(
                payload.title
                if "title" in fields_set and payload.title is not None
                else existing.title
            ),
            subtitle=(
                payload.subtitle.strip()
                if "subtitle" in fields_set and payload.subtitle is not None
                else existing.subtitle
            ),
            status=(
                payload.status.strip() or existing.status
                if "status" in fields_set and payload.status is not None
                else existing.status
            ),
            location_or_storage=(
                payload.location_or_storage.strip()
                if "location_or_storage" in fields_set and payload.location_or_storage is not None
                else existing.location_or_storage
            ),
            primary_date=(
                payload.primary_date if "primary_date" in fields_set else existing.primary_date
            ),
            expiry_or_next_date=(
                payload.expiry_or_next_date
                if "expiry_or_next_date" in fields_set
                else existing.expiry_or_next_date
            ),
            rating=payload.rating if "rating" in fields_set else existing.rating,
            notes=(
                payload.notes.strip()
                if "notes" in fields_set and payload.notes is not None
                else existing.notes
            ),
            tags=tags,
            attributes=(
                payload.attributes
                if "attributes" in fields_set and payload.attributes is not None
                else existing.attributes
            ),
            created_at=existing.created_at,
            updated_at=existing.updated_at,
        )
        saved = self._repo.update_record(updated)
        if saved is None:
            raise NotFoundError(f"Record '{record_id}' not found.")
        return saved

    def delete_record(self, record_id: str) -> None:
        if not self._repo.delete_record(record_id):
            raise NotFoundError(f"Record '{record_id}' not found.")
