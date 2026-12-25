"""API tests for Smruthi Unified Records (Personal Memory Vault)."""

from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(tmp_path / "records_test.db"))
    monkeypatch.setenv("SMRUTHI_MEDIA_DIR", str(tmp_path / "media"))
    with TestClient(app) as test_client:
        yield test_client


def test_records_crud_filtering_summary_and_media(client: TestClient) -> None:
    soon_iso = (date.today() + timedelta(days=10)).isoformat()
    later_iso = (date.today() + timedelta(days=90)).isoformat()

    # Create an item record with warranty expiring soon
    item_resp = client.post(
        "/api/records",
        json={
            "record_type": "item",
            "title": "Sony WH-1000XM5",
            "subtitle": "Noise cancelling headphones",
            "status": "owned",
            "location_or_storage": "Study desk top drawer",
            "primary_date": "2025-12-26",
            "expiry_or_next_date": soon_iso,
            "rating": 5,
            "notes": "Bought with 1-year extended warranty.",
            "tags": ["audio", "gadgets", "audio"],
            "attributes": {"category": "Electronics", "serial_number": "SN-9988"},
        },
    )
    assert item_resp.status_code == 201
    item = item_resp.json()
    assert item["record_type"] == "item"
    assert item["tags"] == ["audio", "gadgets"]
    assert item["attributes"] == {"category": "Electronics", "serial_number": "SN-9988"}

    # Create a document record expiring later
    doc_resp = client.post(
        "/api/records",
        json={
            "record_type": "document",
            "title": "Indian Passport",
            "subtitle": "Z1234567",
            "status": "active",
            "location_or_storage": "Blue fireproof folder",
            "expiry_or_next_date": later_iso,
            "tags": ["id", "travel"],
        },
    )
    assert doc_resp.status_code == 201

    # Summary counts
    summary = client.get("/api/records/summary", params={"expiring_within_days": 30}).json()
    assert summary["total"] == 2
    assert summary["expiring_soon"] == 1
    assert summary["by_type"] == {"item": 1, "document": 1}

    # Filter by type, query, and expiring_within_days
    only_items = client.get("/api/records", params={"record_type": "item"}).json()
    assert [r["id"] for r in only_items] == [item["id"]]

    by_search = client.get("/api/records", params={"q": "fireproof"}).json()
    assert len(by_search) == 1
    assert by_search[0]["title"] == "Indian Passport"

    expiring = client.get("/api/records", params={"expiring_within_days": 30}).json()
    assert [r["id"] for r in expiring] == [item["id"]]

    # Partial update
    updated = client.put(
        f"/api/records/{item['id']}",
        json={
            "location_or_storage": "Bedroom wardrobe shelf",
            "status": "lent",
            "attributes": {"category": "Electronics", "lent_to": "Kiran"},
        },
    )
    assert updated.status_code == 200
    assert updated.json()["location_or_storage"] == "Bedroom wardrobe shelf"
    assert updated.json()["status"] == "lent"
    assert updated.json()["attributes"]["lent_to"] == "Kiran"

    # Photo attachment on entity_type="record"
    upload = client.post(
        "/api/media/upload",
        data={"entity_type": "record", "entity_id": item["id"], "caption": "Receipt photo"},
        files={"file": ("receipt.jpg", b"\xff\xd8\xff\xe0fake-jpeg-bytes", "image/jpeg")},
    )
    assert upload.status_code == 201
    assert upload.json()["entity_type"] == "record"

    attachments = client.get(
        "/api/media", params={"entity_type": "record", "entity_id": item["id"]}
    ).json()
    assert len(attachments) == 1

    # Delete
    assert client.delete(f"/api/records/{item['id']}").status_code == 204
    assert client.get(f"/api/records/{item['id']}").status_code == 404


def test_records_validation_errors(client: TestClient) -> None:
    bad_type = client.post("/api/records", json={"record_type": "invalid", "title": "Oops"})
    assert bad_type.status_code == 422

    bad_date = client.post(
        "/api/records",
        json={"record_type": "item", "title": "Chair", "expiry_or_next_date": "26-12-2026"},
    )
    assert bad_date.status_code == 422

    missing = client.put("/api/records/does-not-exist", json={"title": "Ghost"})
    assert missing.status_code == 404
