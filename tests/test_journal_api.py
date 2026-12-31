"""API tests for Smruthi Journal FastAPI + SQLite backend."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    db_file = tmp_path / "test_smruthi.db"
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(db_file))
    with TestClient(app) as test_client:
        yield test_client


def test_health(client: TestClient) -> None:
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok", "app": "smruthi-journal"}


def test_list_books_and_seeded_entries(client: TestClient) -> None:
    books = client.get("/api/journal/books")
    assert books.status_code == 200
    book_ids = [b["id"] for b in books.json()]
    assert book_ids == ["all", "daily", "books"]

    entries = client.get("/api/journal/entries")
    assert entries.status_code == 200
    data = entries.json()
    assert len(data) >= 9
    assert any(e["media"] for e in data)
    assert any(e["location"] for e in data)


def test_filter_entries_by_book_query_and_media_type(client: TestClient) -> None:
    books_only = client.get("/api/journal/entries", params={"book_id": "books"}).json()
    assert len(books_only) >= 3
    assert all(e["journal_id"] == "books" for e in books_only)

    hampi = client.get("/api/journal/entries", params={"q": "hampi"}).json()
    assert len(hampi) == 1
    assert "Hampi" in hampi[0]["location"]["place_name"]

    audio = client.get("/api/journal/entries", params={"media_type": "AUDIO"}).json()
    assert len(audio) >= 1
    assert all(any(m["type"] == "AUDIO" for m in e["media"]) for e in audio)


def test_create_get_and_delete_entry(client: TestClient) -> None:
    payload = {
        "journal_id": "daily",
        "title": "Evening walk in Cubbon Park",
        "body": "Fresh breeze after light rain.",
        "entry_date": "2024-06-16",
        "time_label": "6:30 PM IST",
        "tags": ["walk", "evening"],
        "location": {
            "place_name": "Cubbon Park, Bengaluru",
            "region": "Karnataka",
            "latitude": 12.9763,
            "longitude": 77.5929,
        },
        "weather": {"text": "26 / 17 °C", "condition": "partly-cloudy-day"},
        "media": [
            {
                "type": "PHOTO",
                "caption": "Cubbon Park trees",
                "artwork": "FOREST_TRAIL",
            }
        ],
    }
    created = client.post("/api/journal/entries", json=payload)
    assert created.status_code == 201
    entry = created.json()
    assert entry["title"] == "Evening walk in Cubbon Park"
    assert len(entry["media"]) == 1
    assert entry["location"]["place_name"] == "Cubbon Park, Bengaluru"
    assert entry["weather"] == {"text": "26 / 17 °C", "condition": "partly-cloudy-day"}

    fetched = client.get(f"/api/journal/entries/{entry['id']}")
    assert fetched.status_code == 200
    assert fetched.json()["id"] == entry["id"]
    assert fetched.json()["weather"] == entry["weather"]

    deleted = client.delete(f"/api/journal/entries/{entry['id']}")
    assert deleted.status_code == 204

    missing = client.get(f"/api/journal/entries/{entry['id']}")
    assert missing.status_code == 404


def test_error_mappings(client: TestClient) -> None:
    empty_entry = client.post(
        "/api/journal/entries",
        json={"journal_id": "daily", "title": "  ", "body": "", "entry_date": "2024-06-16"},
    )
    assert empty_entry.status_code == 409

    bad_date = client.post(
        "/api/journal/entries",
        json={"journal_id": "daily", "title": "Test", "body": "Hi", "entry_date": "16-06-2024"},
    )
    assert bad_date.status_code == 422

    missing_book = client.post(
        "/api/journal/entries",
        json={"journal_id": "unknown", "title": "Test", "body": "Hi", "entry_date": "2024-06-16"},
    )
    assert missing_book.status_code == 404


def test_update_entry_partial_book_location_and_media_preservation(client: TestClient) -> None:
    created = client.post(
        "/api/journal/entries",
        json={
            "journal_id": "daily",
            "title": "Draft note",
            "body": "Initial body text.",
            "entry_date": "2024-06-16",
            "time_label": "6:30 PM IST",
            "tags": ["draft"],
            "location": {
                "place_name": "Cubbon Park, Bengaluru",
                "region": "Karnataka",
                "latitude": 12.9763,
                "longitude": 77.5929,
            },
            "media": [
                {
                    "type": "PHOTO",
                    "caption": "Cubbon Park trees",
                    "artwork": "FOREST_TRAIL",
                }
            ],
        },
    )
    assert created.status_code == 201
    entry_id = created.json()["id"]
    media_id = created.json()["media"][0]["id"]

    # Partial update: edit title, body, tags, and move to 'books'; omit location so it stays intact
    updated = client.put(
        f"/api/journal/entries/{entry_id}",
        json={
            "journal_id": "books",
            "title": "Refined book note",
            "body": "Updated reflection with takeaways.",
            "entry_date": "2024-06-17",
            "tags": ["books", "refined"],
        },
    )
    assert updated.status_code == 200
    body = updated.json()
    assert body["id"] == entry_id
    assert body["journal_id"] == "books"
    assert body["title"] == "Refined book note"
    assert body["body"] == "Updated reflection with takeaways."
    assert body["entry_date"] == "2024-06-17"
    assert body["time_label"] == "6:30 PM IST"
    assert body["tags"] == ["books", "refined"]
    assert body["location"]["place_name"] == "Cubbon Park, Bengaluru"
    assert len(body["media"]) == 1
    assert body["media"][0]["id"] == media_id

    # Explicit location=null clears location while leaving other fields intact
    cleared_loc = client.put(
        f"/api/journal/entries/{entry_id}",
        json={"location": None},
    )
    assert cleared_loc.status_code == 200
    assert cleared_loc.json()["location"] is None
    assert cleared_loc.json()["title"] == "Refined book note"


def test_update_entry_error_mappings(client: TestClient) -> None:
    missing = client.put("/api/journal/entries/does-not-exist", json={"title": "Hello"})
    assert missing.status_code == 404

    created = client.post(
        "/api/journal/entries",
        json={"journal_id": "daily", "title": "Keep me", "body": "Some text", "entry_date": "2024-06-16"},
    ).json()
    entry_id = created["id"]

    unknown_book = client.put(f"/api/journal/entries/{entry_id}", json={"journal_id": "unknown"})
    assert unknown_book.status_code == 404

    both_blank = client.put(f"/api/journal/entries/{entry_id}", json={"title": "   ", "body": ""})
    assert both_blank.status_code == 409

    bad_date = client.put(f"/api/journal/entries/{entry_id}", json={"entry_date": "16/06/2024"})
    assert bad_date.status_code == 422
