"""Journal city-search service, independent of HTTP and persistence."""

from app.core.exceptions import ConflictError
from app.modules.journal.interfaces import CitySearchProvider
from app.modules.journal.models import EntryLocation


class CitySearchService:
    """Validate explicit city searches before invoking the provider."""

    def __init__(self, provider: CitySearchProvider):
        self._provider = provider

    def search(self, query: str) -> list[EntryLocation]:
        query = " ".join(query.split())
        if not 2 <= len(query) <= 160:
            raise ConflictError("Enter a city name between 2 and 160 characters")
        return self._provider.search(query)
