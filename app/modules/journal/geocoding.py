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
