"""FastAPI dependency wiring for the journal module."""

from __future__ import annotations

from fastapi import Request

from app.modules.journal.repository import SqliteJournalRepository
from app.modules.journal.service import JournalService
from app.modules.journal.city_search import CitySearchService
from app.modules.journal.geocoding import NominatimCitySearch


def get_city_search_service(request: Request) -> CitySearchService:
    """Wire the configured city-search adapter."""
    return CitySearchService(NominatimCitySearch(request.app.state.database_path, request.app.state.config.geocoding_url))


def get_journal_service(request: Request) -> JournalService:
    repository = SqliteJournalRepository(request.app.state.database_path)
    return JournalService(repository)
