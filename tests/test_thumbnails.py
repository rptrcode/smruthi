"""Preview delivery should preserve originals, orientation, and cache lifecycle."""

from io import BytesIO

from fastapi.testclient import TestClient
from PIL import Image

from app.main import app


def test_preview_sizes_orientation_cache_and_delete(monkeypatch, tmp_path):
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(tmp_path / "journal.db"))
    monkeypatch.setenv("SMRUTHI_MEDIA_DIR", str(tmp_path / "media"))
    image = Image.new("RGB", (800, 400), "green")
    exif = Image.Exif()
    exif[274] = 6
    original = BytesIO()
    image.save(original, format="JPEG", exif=exif)
    with TestClient(app) as client:
        entry = client.post("/api/journal/entries", json={"title": "Picture", "entry_date": "2000-02-03"}).json()
        attachment = client.post("/api/media/upload", data={"entity_type": "journal_entry", "entity_id": entry["id"]},
                                 files={"file": ("landscape.jpg", original.getvalue(), "image/jpeg")}).json()
        for size in (128, 256):
            response = client.get(f"/api/media/{attachment['id']}/thumbnail?size={size}")
            assert response.status_code == 200
            with Image.open(BytesIO(response.content)) as thumbnail:
                assert thumbnail.size == (size // 2, size)
                assert not thumbnail.getexif()
            cached = next((tmp_path / "media" / "thumbnails").glob(f"*-{size}.jpg"))
            modified = cached.stat().st_mtime_ns
            assert client.get(f"/api/media/{attachment['id']}/thumbnail?size={size}").content == response.content
            assert cached.stat().st_mtime_ns == modified
        assert client.get(attachment["file_url"]).content == original.getvalue()
        assert client.get(f"/api/media/{attachment['id']}/thumbnail?size=129").status_code == 409
        assert client.delete(f"/api/media/{attachment['id']}").status_code == 204
        assert not list((tmp_path / "media" / "thumbnails").glob("*.jpg"))
        assert client.get(f"/api/media/{attachment['id']}/thumbnail").status_code == 404
