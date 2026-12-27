"""Photo EXIF coordinates must propagate to Journal without changing dates."""

from io import BytesIO
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

from app.main import app
from app.modules.journal import photo_locations
from app.modules.media.photo_locations import PhotoLocationService
from app.modules.media.photo_metadata import read_photo_coordinates
from app.modules.media.repository import SqliteMediaRepository
from app.modules.media.storage import LocalMediaStorage


def photo(reference="N", longitude_reference="E"):
    image = Image.new("RGB", (8, 8))
    exif = Image.Exif()
    exif[34853] = {1: reference, 2: (12.0, 30.0, 0.0), 3: longitude_reference, 4: (77.0, 15.0, 0.0)}
    output = BytesIO()
    image.save(output, format="JPEG", exif=exif)
    return output.getvalue()


def test_gps_hemispheres_and_invalid_metadata():
    assert read_photo_coordinates(photo()) == (12.5, 77.25)
    assert read_photo_coordinates(photo("S", "W")) == (-12.5, -77.25)
    assert read_photo_coordinates(photo("X")) is None
    assert read_photo_coordinates(b"not an image") is None


def test_upload_retry_and_backfill_preserve_journal_schedule(tmp_path: Path, monkeypatch):
    database = tmp_path / "test.db"
    media = tmp_path / "media"
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(database))
    monkeypatch.setenv("SMRUTHI_MEDIA_DIR", str(media))
    with TestClient(app) as client:
        entry = client.post("/api/journal/entries", json={
            "title": "Old memory", "entry_date": "2001-02-03", "time_label": "05:06",
            "location": {"place_name": "Wrong place", "latitude": 1, "longitude": 2},
        }).json()
        payload = {"entity_type": "journal_entry", "entity_id": entry["id"], "client_ref": "gps-retry"}
        response = client.post("/api/media/upload", data=payload, files={"file": ("old.jpg", photo(), "image/jpeg")})
        assert response.status_code == 201
        saved = client.get(f"/api/journal/entries/{entry['id']}").json()
        assert saved["location"]["latitude"] == 12.5
        assert saved["location"]["longitude"] == 77.25
        assert (saved["entry_date"], saved["time_label"]) == ("2001-02-03", "05:06")
        # Simulate an old attachment whose metadata was never applied.
        client.put(f"/api/journal/entries/{entry['id']}", json={"location": None})
        locations = PhotoLocationService(SqliteMediaRepository(database), LocalMediaStorage(media), photo_locations(database))
        assert locations.backfill()["entries_updated"] == 1
        assert locations.backfill()["entries_updated"] == 0
        retry = client.post("/api/media/upload", data=payload, files={"file": ("old.jpg", photo(), "image/jpeg")})
        assert retry.json()["id"] == response.json()["id"]
        client.post("/api/media/upload", data={"entity_type": "journal_entry", "entity_id": entry["id"]},
                    files={"file": ("bad.jpg", b"no GPS", "image/jpeg")})
        assert client.get(f"/api/journal/entries/{entry['id']}").json()["location"]["latitude"] == 12.5
        # Simulate a later valid photo using repository-owned attachment creation.
        repository = SqliteMediaRepository(database)
        (media / "new.jpg").write_bytes(photo("S", "W"))
        repository.create_attachment(
            attachment_id="zz-newest", entity_type="journal_entry", entity_id=entry["id"],
            media_type="PHOTO", original_filename="new.jpg", content_type="image/jpeg",
            stored_path="new.jpg", size_bytes=len(photo("S", "W")), caption="", client_ref=None,
        )
        # Retry must not restore an older photo's coordinates over newer metadata.
        client.post("/api/media/upload", data=payload, files={"file": ("old.jpg", photo(), "image/jpeg")})
        assert client.get(f"/api/journal/entries/{entry['id']}").json()["location"]["latitude"] == -12.5
        client.delete(f"/api/journal/entries/{entry['id']}")
        assert locations.backfill()["entries_updated"] == 0
