"""Tests for client-supplied UUIDs and idempotent retry behavior across offline-synced modules."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(tmp_path / "offline_idem_test.db"))
    monkeypatch.setenv("SMRUTHI_MEDIA_DIR", str(tmp_path / "media"))
    with TestClient(app) as test_client:
        yield test_client


def test_journal_entry_create_is_idempotent_with_client_id(client: TestClient) -> None:
    payload = {
        "id": "e-offline-001",
        "journal_id": "daily",
        "title": "Offline walk note",
        "body": "Written without internet.",
        "entry_date": "2026-12-26",
        "time_label": "08:30 AM IST",
        "tags": ["offline"],
    }
    first = client.post("/api/journal/entries", json=payload)
    assert first.status_code == 201
    assert first.json()["id"] == "e-offline-001"

    # Retrying the same POST returns the existing entry without duplicating
    second = client.post("/api/journal/entries", json=payload)
    assert second.status_code == 201
    assert second.json()["id"] == "e-offline-001"

    entries = client.get("/api/journal/entries").json()
    assert sum(1 for e in entries if e["id"] == "e-offline-001") == 1


def test_record_create_is_idempotent_with_client_id(client: TestClient) -> None:
    payload = {
        "id": "rec-offline-001",
        "record_type": "item",
        "title": "Passport Copy",
        "location_or_storage": "Top drawer",
    }
    first = client.post("/api/records", json=payload)
    assert first.status_code == 201
    assert first.json()["id"] == "rec-offline-001"

    second = client.post("/api/records", json=payload)
    assert second.status_code == 201
    assert second.json()["id"] == "rec-offline-001"
    assert len(client.get("/api/records").json()) == 1


def test_book_and_note_create_are_idempotent_with_client_ids(client: TestClient) -> None:
    book_payload = {
        "id": "book-offline-001",
        "title": "Offline Reading",
        "author": "Test Author",
    }
    first_book = client.post("/api/books", json=book_payload)
    assert first_book.status_code == 201
    assert first_book.json()["id"] == "book-offline-001"
    second_book = client.post("/api/books", json=book_payload)
    assert second_book.status_code == 201
    assert second_book.json()["id"] == "book-offline-001"
    assert len(client.get("/api/books").json()) == 1

    note_payload = {
        "id": "bnote-offline-001",
        "note_type": "quote",
        "page_number": 42,
        "content": "A memorable offline quote.",
    }
    first_note = client.post("/api/books/book-offline-001/notes", json=note_payload)
    assert first_note.status_code == 201
    assert first_note.json()["id"] == "bnote-offline-001"
    second_note = client.post("/api/books/book-offline-001/notes", json=note_payload)
    assert second_note.status_code == 201
    assert second_note.json()["id"] == "bnote-offline-001"
    book_after = client.get("/api/books/book-offline-001").json()
    assert len(book_after["notes"]) == 1


def test_tasks_projects_outline_and_subtasks_are_idempotent_with_client_ids(
    client: TestClient,
) -> None:
    proj_payload = {"id": "proj-offline-001", "name": "Offline Project", "color": "#38bdf8"}
    assert client.post("/api/task-projects", json=proj_payload).status_code == 201
    assert client.post("/api/task-projects", json=proj_payload).status_code == 201
    assert len(client.get("/api/task-projects").json()) == 1

    outline_payload = {
        "id": "proj-outline-001",
        "name": "Offline Idea",
        "status": "idea",
        "description": "Captured offline",
        "tasks": [
            {"id": "task-outline-001", "title": "First step", "subtasks": ["Sub A"]},
        ],
    }
    o1 = client.post("/api/task-projects/outline", json=outline_payload)
    assert o1.status_code == 201
    assert o1.json()["project"]["id"] == "proj-outline-001"
    assert o1.json()["tasks"][0]["id"] == "task-outline-001"
    o2 = client.post("/api/task-projects/outline", json=outline_payload)
    assert o2.status_code == 201
    assert o2.json()["project"]["id"] == "proj-outline-001"

    task_payload = {
        "id": "task-offline-001",
        "title": "Standalone offline task",
        "project_id": "proj-offline-001",
    }
    assert client.post("/api/tasks", json=task_payload).status_code == 201
    assert client.post("/api/tasks", json=task_payload).status_code == 201

    sub_payload = {"id": "sub-offline-001", "title": "Offline subtask"}
    assert client.post("/api/tasks/task-offline-001/subtasks", json=sub_payload).status_code == 201
    assert client.post("/api/tasks/task-offline-001/subtasks", json=sub_payload).status_code == 201

    fetched = client.get("/api/tasks/task-offline-001").json()
    assert len(fetched["subtasks"]) == 1
    assert fetched["subtasks"][0]["id"] == "sub-offline-001"


def test_habit_create_is_idempotent_with_client_id(client: TestClient) -> None:
    payload = {"id": "hab-offline-001", "name": "Offline Meditation", "color": "#10b981"}
    first = client.post("/api/habits", json=payload)
    assert first.status_code == 201
    assert first.json()["id"] == "hab-offline-001"

    second = client.post("/api/habits", json=payload)
    assert second.status_code == 201
    assert second.json()["id"] == "hab-offline-001"
    assert len(client.get("/api/habits").json()) == 1
