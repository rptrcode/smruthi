"""Thin FastAPI router for Unified Records (Personal Memory Vault)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Response, status

from app.modules.records.dependencies import get_records_service
from app.modules.records.models import RecordItem
from app.modules.records.schemas import (
    RecordCreate,
    RecordOut,
    RecordsSummaryOut,
    RecordTypeLiteral,
    RecordUpdate,
)
from app.modules.records.service import RecordsService

router = APIRouter(prefix="/api/records", tags=["records"])


def _serialize(rec: RecordItem) -> RecordOut:
    return RecordOut(
        id=rec.id,
        record_type=rec.record_type,  # type: ignore[arg-type]
        title=rec.title,
        subtitle=rec.subtitle,
        status=rec.status,
        location_or_storage=rec.location_or_storage,
        primary_date=rec.primary_date,
        expiry_or_next_date=rec.expiry_or_next_date,
        rating=rec.rating,
        notes=rec.notes,
        tags=rec.tags,
        attributes=rec.attributes,
        created_at=rec.created_at,
        updated_at=rec.updated_at,
    )


@router.get("/summary", response_model=RecordsSummaryOut)
def get_summary(
    expiring_within_days: int = Query(default=30, ge=1, le=365),
    service: RecordsService = Depends(get_records_service),
) -> RecordsSummaryOut:
    summary = service.get_summary(expiring_within_days=expiring_within_days)
    return RecordsSummaryOut(
        total=summary.total,
        expiring_soon=summary.expiring_soon,
        by_type=summary.by_type,
    )


@router.get("", response_model=list[RecordOut])
def list_records(
    record_type: RecordTypeLiteral | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None),
    expiring_within_days: int | None = Query(default=None, ge=1, le=365),
    service: RecordsService = Depends(get_records_service),
) -> list[RecordOut]:
    items = service.list_records(
        record_type=record_type,
        status=status_filter,
        query=q,
        expiring_within_days=expiring_within_days,
    )
    return [_serialize(r) for r in items]


@router.get("/{record_id}", response_model=RecordOut)
def get_record(
    record_id: str,
    service: RecordsService = Depends(get_records_service),
) -> RecordOut:
    return _serialize(service.get_record(record_id))


@router.post("", response_model=RecordOut, status_code=status.HTTP_201_CREATED)
def create_record(
    payload: RecordCreate,
    service: RecordsService = Depends(get_records_service),
) -> RecordOut:
    return _serialize(service.create_record(payload))


@router.put("/{record_id}", response_model=RecordOut)
def update_record(
    record_id: str,
    payload: RecordUpdate,
    service: RecordsService = Depends(get_records_service),
) -> RecordOut:
    return _serialize(service.update_record(record_id, payload))


@router.delete("/{record_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_record(
    record_id: str,
    service: RecordsService = Depends(get_records_service),
) -> Response:
    service.delete_record(record_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
