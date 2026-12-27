"""Nominatim adapter with a process-wide request gate and persistent query cache."""

import json
import logging
import math
import threading
import time
from dataclasses import asdict
from pathlib import Path

import httpx

from app.core.database import connect
from app.core.exceptions import ExternalServiceError
from app.modules.journal.models import EntryLocation

logger = logging.getLogger(__name__)
_request_gate = threading.Lock()
_last_request = 0.0


class NominatimCitySearch:
    """Search cities on demand, cache for 24 hours, and identify this application."""

    def __init__(self, path: Path, url: str, transport=None):
        self._path = path
        self._url = url
        self._transport = transport

    def search(self, query: str) -> list[EntryLocation]:
        global _last_request
        key = f"{self._url}|{query.casefold()}"
        with _request_gate:
            with connect(self._path) as database:
                database.execute("CREATE TABLE IF NOT EXISTS journal_city_cache (query TEXT PRIMARY KEY, results TEXT NOT NULL, expires REAL NOT NULL)")
                row = database.execute("SELECT results FROM journal_city_cache WHERE query=? AND expires>?", (key, time.time())).fetchone()
            if row:
                return [EntryLocation(**item) for item in json.loads(row[0])]
            for attempt in range(2):
                response = None
                time.sleep(max(0, 1.1 - (time.monotonic() - _last_request)))
                _last_request = time.monotonic()
                try:
                    with httpx.Client(timeout=5, transport=self._transport, headers={"User-Agent": "SmruthiJournal/0.1 (+https://smruthi.siritech.cc)"}) as client:
                        response = client.get(self._url, params={"city": query, "format": "jsonv2", "addressdetails": 1, "limit": 5})
                        response.raise_for_status()
                        locations = []
                        for item in response.json():
                            latitude, longitude = float(item["lat"]), float(item["lon"])
                            if not math.isfinite(latitude) or not math.isfinite(longitude) or abs(latitude) > 90 or abs(longitude) > 180:
                                continue
                            address = item.get("address", {})
                            name = address.get("city") or address.get("town") or address.get("village") or item.get("name") or query
                            region = ", ".join(filter(None, [address.get("state"), address.get("country")]))
                            locations.append(EntryLocation(name[:160], region[:120], latitude, longitude))
                    with connect(self._path) as database:
                        database.execute("INSERT OR REPLACE INTO journal_city_cache VALUES (?, ?, ?)", (key, json.dumps([asdict(item) for item in locations]), time.time() + 86400))
                    return locations
                except (httpx.HTTPError, ValueError, TypeError, KeyError):
                    logger.warning("City search provider failed attempt=%s", attempt + 1, exc_info=True)
                    # Respect provider throttling instead of retrying 429 or other client errors.
                    if response is not None and 400 <= response.status_code < 500:
                        break
            raise ExternalServiceError("City search is unavailable. Please try again later.")

    def reverse(self, latitude: float, longitude: float) -> EntryLocation:
        """Reverse-geocode coordinates into a normalized city/region with 24h caching."""
        global _last_request
        reverse_url = (
            self._url[:-7] + "/reverse"
            if self._url.endswith("/search")
            else self._url.rstrip("/") + "/reverse"
        )
        key = f"{reverse_url}|{latitude:.3f},{longitude:.3f}"
        with _request_gate:
            with connect(self._path) as database:
                database.execute(
                    "CREATE TABLE IF NOT EXISTS journal_city_cache (query TEXT PRIMARY KEY, results TEXT NOT NULL, expires REAL NOT NULL)"
                )
                row = database.execute(
                    "SELECT results FROM journal_city_cache WHERE query=? AND expires>?",
                    (key, time.time()),
                ).fetchone()
            if row:
                data = json.loads(row[0])
                return EntryLocation(**data)
            for attempt in range(2):
                response = None
                time.sleep(max(0, 1.1 - (time.monotonic() - _last_request)))
                _last_request = time.monotonic()
                try:
                    with httpx.Client(
                        timeout=5,
                        transport=self._transport,
                        headers={"User-Agent": "SmruthiJournal/0.1 (+https://smruthi.siritech.cc)"},
                    ) as client:
                        response = client.get(
                            reverse_url,
                            params={"lat": latitude, "lon": longitude, "format": "jsonv2", "addressdetails": 1},
                        )
                        response.raise_for_status()
                        item = response.json()
                        address = item.get("address", {}) if isinstance(item, dict) else {}
                        name = (
                            address.get("city")
                            or address.get("town")
                            or address.get("village")
                            or address.get("suburb")
                            or address.get("county")
                            or (item.get("name") if isinstance(item, dict) else None)
                            or f"{latitude:.4f}, {longitude:.4f}"
                        )
                        region = ", ".join(filter(None, [address.get("state"), address.get("country")]))
                        loc = EntryLocation(str(name)[:160], region[:120], latitude, longitude)
                    with connect(self._path) as database:
                        database.execute(
                            "INSERT OR REPLACE INTO journal_city_cache VALUES (?, ?, ?)",
                            (key, json.dumps(asdict(loc)), time.time() + 86400),
                        )
                    return loc
                except (httpx.HTTPError, ValueError, TypeError, KeyError):
                    logger.warning("Reverse geocode failed attempt=%s", attempt + 1, exc_info=True)
                    if response is not None and 400 <= response.status_code < 500:
                        break
            raise ExternalServiceError("Reverse geocoding is unavailable. Please try again later.")
