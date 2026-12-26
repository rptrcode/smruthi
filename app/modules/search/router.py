"""Thin FastAPI router for Universal Search."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.modules.search.dependencies import get_search_service
from app.modules.search.schemas import (
    ALL_SEARCH_TYPES,
    SearchEntityLiteral,
    SearchHitOut,
    SearchResponseOut,
)
from app.modules.search.service import SearchService

router = APIRouter(prefix="/api/search", tags=["search"])


@router.get("", response_model=SearchResponseOut)
def universal_search(
    q: str = Query(default="", max_length=200),
    limit: int = Query(default=8, ge=1, le=25),
    types: str | None = Query(default=None),
    service: SearchService = Depends(get_search_service),
) -> SearchResponseOut:
    parsed_types: list[str] | None = None
    if types:
        parsed_types = [t.strip() for t in types.split(",") if t.strip()]

    result = service.search(query=q, types=parsed_types, limit=limit)
    groups_out: dict[SearchEntityLiteral, list[SearchHitOut]] = {}
    for key in ALL_SEARCH_TYPES:
        groups_out[key] = [
            SearchHitOut(
                id=h.id,
                entity_type=h.entity_type,  # type: ignore[arg-type]
                title=h.title,
                subtitle=h.subtitle,
                snippet=h.snippet,
                badge=h.badge,
                parent_id=h.parent_id,
            )
            for h in result.groups.get(key, [])
        ]
    return SearchResponseOut(
        query=result.query,
        total=result.total,
        groups=groups_out,
    )
