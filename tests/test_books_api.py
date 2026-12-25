"""API tests for Smruthi Book & Reading Tracker."""

from __future__ import annotations

from datetime import date
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(tmp_path / "books_test.db"))
    monkeypatch.setenv("SMRUTHI_MEDIA_DIR", str(tmp_path / "media"))
    with TestClient(app) as test_client:
        yield test_client


def test_books_crud_progress_notes_summary_and_media(client: TestClient) -> None:
    today_iso = date.today().isoformat()

    # Create a book currently being read (started_on auto-populated)
    resp = client.post(
        "/api/books",
        json={
            "title": "Malegalalli Madumagalu",
            "author": "Kuvempu",
            "format": "physical",
            "language": "Kannada",
            "status": "reading",
            "total_pages": 700,
            "current_page": 210,
            "shelf_location": "Living room top shelf",
            "tags": ["kannada", "classic", "kannada"],
            "review": "Rich forest imagery and characters.",
        },
    )
    assert resp.status_code == 201
    book = resp.json()
    assert book["started_on"] == today_iso
    assert book["progress_percent"] == 30
    assert book["tags"] == ["kannada", "classic"]
    assert book["notes"] == []

    # Create a second book that is lent out and finished
    finished_resp = client.post(
        "/api/books",
        json={
            "title": "Atomic Habits",
            "author": "James Clear",
            "format": "physical",
            "status": "finished",
            "total_pages": 320,
            "rating": 5,
            "lent_to": "Arjun",
        },
    )
    assert finished_resp.status_code == 201
    finished = finished_resp.json()
    assert finished["finished_on"] == today_iso
    assert finished["current_page"] == 320
    assert finished["progress_percent"] == 100
    assert finished["lent_to"] == "Arjun"
    assert finished["lent_on"] == today_iso

    # Summary check
    summary = client.get("/api/books/summary").json()
    assert summary["total"] == 2
    assert summary["reading_now"] == 1
    assert summary["finished_this_year"] == 1
    assert summary["pages_read"] == 210 + 320
    assert summary["lent_out"] == 1
    assert summary["by_status"] == {"reading": 1, "finished": 1}

    # Filter & search
    reading_list = client.get("/api/books", params={"status": "reading"}).json()
    assert [b["id"] for b in reading_list] == [book["id"]]

    lent_list = client.get("/api/books", params={"lent_only": True}).json()
    assert [b["id"] for b in lent_list] == [finished["id"]]

    search_list = client.get("/api/books", params={"q": "kuvempu"}).json()
    assert [b["id"] for b in search_list] == [book["id"]]

    # Add a quote / highlight note to the book
    note_resp = client.post(
        f"/api/books/{book['id']}/notes",
        json={
            "note_type": "quote",
            "page_number": 195,
            "chapter": "Chapter 8",
            "content": "Memorable passage from the Malnad hills.",
        },
    )
    assert note_resp.status_code == 201
    note = note_resp.json()
    assert note["page_number"] == 195

    fetched = client.get(f"/api/books/{book['id']}").json()
    assert len(fetched["notes"]) == 1
    assert fetched["notes"][0]["id"] == note["id"]

    # Update page progress and then mark finished
    prog_resp = client.put(f"/api/books/{book['id']}", json={"current_page": 350})
    assert prog_resp.status_code == 200
    assert prog_resp.json()["progress_percent"] == 50

    done_resp = client.put(f"/api/books/{book['id']}", json={"status": "finished", "rating": 5})
    assert done_resp.status_code == 200
    assert done_resp.json()["current_page"] == 700
    assert done_resp.json()["progress_percent"] == 100
    assert done_resp.json()["finished_on"] == today_iso

    # Upload cover photo attachment via /api/media (entity_type="book")
    upload = client.post(
        "/api/media/upload",
        data={"entity_type": "book", "entity_id": book["id"], "caption": "Book cover"},
        files={"file": ("cover.jpg", b"\xff\xd8\xff\xe0fake-jpeg-bytes", "image/jpeg")},
    )
    assert upload.status_code == 201
    assert upload.json()["entity_type"] == "book"

    attachments = client.get(
        "/api/media", params={"entity_type": "book", "entity_id": book["id"]}
    ).json()
    assert len(attachments) == 1

    # Delete note and delete book
    assert client.delete(f"/api/books/{book['id']}/notes/{note['id']}").status_code == 204
    assert client.get(f"/api/books/{book['id']}").json()["notes"] == []

    assert client.delete(f"/api/books/{book['id']}").status_code == 204
    assert client.get(f"/api/books/{book['id']}").status_code == 404


def test_books_validation_errors(client: TestClient) -> None:
    assert client.post("/api/books", json={"title": "   "}).status_code == 422
    assert (
        client.post("/api/books", json={"title": "Test", "status": "unknown"}).status_code == 422
    )
    assert (
        client.post("/api/books", json={"title": "Test", "started_on": "26-12-2026"}).status_code
        == 422
    )
    assert client.put("/api/books/missing-id", json={"title": "Nope"}).status_code == 404
    assert (
        client.post("/api/books/missing-id/notes", json={"content": "Quote"}).status_code == 404
    )
