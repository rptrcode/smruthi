"""Exercise explicit city search, provider caching, and saved location contracts."""

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.exceptions import ExternalServiceError
from app.main import app
from app.modules.journal.city_search import CitySearchService
from app.modules.journal.dependencies import get_city_search_service
from app.modules.journal.geocoding import NominatimCitySearch


def test_provider_cache_identification_and_error(monkeypatch, tmp_path):
    calls = []
    monkeypatch.setattr("app.modules.journal.geocoding.time.sleep", lambda _: None)

    def handler(request):
        calls.append(request)
        return httpx.Response(200, json=[{"lat": "12.97", "lon": "77.59", "address": {"city": "Bengaluru", "state": "Karnataka", "country": "India"}}])

    provider = NominatimCitySearch(tmp_path / "cache.db", "https://example.test/search", httpx.MockTransport(handler))
    assert provider.search("Bengaluru")[0].latitude == 12.97
    assert provider.search("bengaluru")[0].place_name == "Bengaluru"
    assert len(calls) == 1
    assert "SmruthiJournal" in calls[0].headers["User-Agent"]
    assert calls[0].url.params["city"] == "Bengaluru"
    throttled = NominatimCitySearch(tmp_path / "cache.db", "https://example.test/limited", httpx.MockTransport(lambda _: httpx.Response(429)))
    with pytest.raises(ExternalServiceError):
        throttled.search("Delhi")


def test_city_endpoint_and_location_edit_roundtrip(monkeypatch, tmp_path):
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(tmp_path / "journal.db"))
    provider = NominatimCitySearch(tmp_path / "journal.db", "https://example.test/search", httpx.MockTransport(
        lambda _: httpx.Response(200, json=[{"lat": "12.97", "lon": "77.59", "address": {"city": "Bengaluru", "country": "India"}}])))
    app.dependency_overrides[get_city_search_service] = lambda: CitySearchService(provider)
    try:
        with TestClient(app) as client:
            assert client.get("/api/journal/cities?q=x").status_code == 422
            places = client.get("/api/journal/cities?q=Bengaluru")
            assert places.status_code == 200
            entry = client.post("/api/journal/entries", json={"title": "No GPS", "entry_date": "2000-02-03", "time_label": "05:06"}).json()
            updated = client.put(f"/api/journal/entries/{entry['id']}", json={"location": places.json()[0]}).json()
            assert updated["location"]["latitude"] == 12.97
            assert "bengaluru" in updated["tags"]
            fetched = client.get(f"/api/journal/entries/{entry['id']}").json()
            assert fetched["entry_date"] == "2000-02-03"
            assert fetched["time_label"] == "05:06"
            assert client.put(f"/api/journal/entries/{entry['id']}", json={"location": None}).json()["location"] is None
    finally:
        app.dependency_overrides.pop(get_city_search_service, None)
