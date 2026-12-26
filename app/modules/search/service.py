"""Business logic for Universal Search."""

from __future__ import annotations

from app.modules.search.models import SearchHit, SearchResponse
from app.modules.search.repository import SearchRepository
from app.modules.search.schemas import ALL_SEARCH_TYPES


class SearchService:
    def __init__(self, repository: SearchRepository) -> None:
        self._repo = repository

    def search(
        self,
        *,
        query: str,
        types: list[str] | None = None,
        limit: int = 8,
    ) -> SearchResponse:
        cleaned = query.strip()
        selected_types = (
            [t for t in types if t in ALL_SEARCH_TYPES]
            if types
            else list(ALL_SEARCH_TYPES)
        )
        groups: dict[str, list[SearchHit]] = {t: [] for t in ALL_SEARCH_TYPES}
        if not cleaned:
            return SearchResponse(query="", total=0, groups=groups)

        total = 0
        for entity_type in selected_types:
            hits = self._repo.search_group(entity_type, cleaned, limit)
            groups[entity_type] = hits
            total += len(hits)

        return SearchResponse(query=cleaned, total=total, groups=groups)
