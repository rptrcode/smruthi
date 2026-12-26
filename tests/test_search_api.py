"""API tests for Smruthi Universal Search (/api/search)."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(tmp_path / "search_test.db"))
    monkeypatch.setenv("SMRUTHI_MEDIA_DIR", str(tmp_path / "media"))
    with TestClient(app) as test_client:
        yield test_client


def test_universal_search_across_all_six_groups(client: TestClient) -> None:
    keyword = "malnad"

    # 1. Journal entry
    j_resp = client.post(
        "/api/journal/entries",
        json={
            "journal_id": "daily",
            "title": "Morning drive through Malnad",
            "body": "Misty coffee estates and rain.",
            "entry_date": "2026-12-26",
            "tags": ["travel"],
        },
    )
    assert j_resp.status_code == 201
    entry_id = j_resp.json()["id"]

    # 2. Record
    r_resp = client.post(
        "/api/records",
        json={
            "record_type": "place",
            "title": "Malnad Homestay",
            "subtitle": "Stay",
            "status": "visited",
            "location_or_storage": "Chikmagalur",
        },
    )
    assert r_resp.status_code == 201
    record_id = r_resp.json()["id"]

    # 3. Book + 4. Book note
    b_resp = client.post(
        "/api/books",
        json={
            "title": "Malegalalli Madumagalu",
            "author": "Kuvempu",
            "status": "reading",
            "review": "Classic set in Malnad forests.",
        },
    )
    assert b_resp.status_code == 201
    book_id = b_resp.json()["id"]

    n_resp = client.post(
        f"/api/books/{book_id}/notes",
        json={
            "note_type": "quote",
            "page_number": 42,
            "chapter": "Ch 2",
            "content": "Monsoon clouds over the Malnad valley.",
        },
    )
    assert n_resp.status_code == 201
    note_id = n_resp.json()["id"]

    # 5. Task
    t_resp = client.post(
        "/api/tasks",
        json={
            "title": "Plan Malnad roadtrip",
            "description": "Book homestay and check tires",
            "priority": 2,
        },
    )
    assert t_resp.status_code == 201
    task_id = t_resp.json()["id"]

    # 6. Habit
    h_resp = client.post("/api/habits", json={"name": "Malnad coffee walk"})
    assert h_resp.status_code == 201
    habit_id = h_resp.json()["id"]

    # Empty query returns zero hits cleanly
    empty = client.get("/api/search", params={"q": "   "}).json()
    assert empty["total"] == 0
    assert all(len(v) == 0 for v in empty["groups"].values())

    # Full cross-app search
    res = client.get("/api/search", params={"q": keyword}).json()
    assert res["query"] == keyword
    assert res["total"] == 6
    assert [h["id"] for h in res["groups"]["journal"]] == [entry_id]
    assert [h["id"] for h in res["groups"]["record"]] == [record_id]
    assert [h["id"] for h in res["groups"]["book"]] == [book_id]
    assert [h["id"] for h in res["groups"]["book_note"]] == [note_id]
    assert res["groups"]["book_note"][0]["parent_id"] == book_id
    assert [h["id"] for h in res["groups"]["task"]] == [task_id]
    assert [h["id"] for h in res["groups"]["habit"]] == [habit_id]

    # Filtered types
    filtered = client.get("/api/search", params={"q": keyword, "types": "book,task"}).json()
    assert filtered["total"] == 2
    assert len(filtered["groups"]["book"]) == 1
    assert len(filtered["groups"]["task"]) == 1
    assert len(filtered["groups"]["journal"]) == 0
    assert len(filtered["groups"]["record"]) == 0
