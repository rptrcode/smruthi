"""Tests for atomic SQLite + media snapshot creation, status API, and isolated restore."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.modules.backups import create_snapshot, restore_snapshot


def test_snapshot_and_isolated_restore_recovers_db_and_media(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    db_file = tmp_path / "live" / "smruthi_core.db"
    media_dir = tmp_path / "live" / "media"
    user_settings_path = tmp_path / "live" / "user-settings.yaml"
    backup_dir = tmp_path / "backups"
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(db_file))
    monkeypatch.setenv("SMRUTHI_MEDIA_DIR", str(media_dir))
    monkeypatch.setenv("SMRUTHI_BACKUP_DIR", str(backup_dir))

    photo_bytes = b"\xff\xd8\xff\xe0RESTORETESTJPG"
    with TestClient(app) as client:
        task = client.post("/api/tasks", json={"title": "Verify backup restore"}).json()
        att = client.post(
            "/api/media/upload",
            data={"entity_type": "task", "entity_id": task["id"], "caption": "Proof"},
            files={"file": ("proof.jpg", photo_bytes, "image/jpeg")},
        ).json()
        settings = client.put("/api/settings", json={"language": "en", "default_tab": "tasks"})
        assert settings.status_code == 200
        assert user_settings_path.exists()

        snap = create_snapshot(
            db_path=db_file,
            media_dir=media_dir,
            user_settings_path=user_settings_path,
            backup_dir=backup_dir,
        )
        assert snap.archive_path.exists()
        assert snap.media_file_count == 1
        assert snap.settings_included is True
        assert snap.encrypted is False

        status_resp = client.get("/api/backups/status")
        assert status_resp.status_code == 200
        status_data = status_resp.json()
        assert status_data["snapshot_count"] == 1
        assert status_data["latest_snapshot"] == snap.archive_path.name

    # Restore into a completely isolated fresh directory
    restored_db = tmp_path / "restored" / "smruthi_core.db"
    restored_media = tmp_path / "restored" / "media"
    restored_settings = tmp_path / "restored" / "user-settings.yaml"
    manifest = restore_snapshot(
        archive_path=snap.archive_path,
        target_db_path=restored_db,
        target_media_dir=restored_media,
        target_user_settings_path=restored_settings,
    )
    assert len(manifest["media_files"]) == 1
    assert restored_settings.exists()

    # Boot the FastAPI app against the restored DB + media and verify both record and bytes
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(restored_db))
    monkeypatch.setenv("SMRUTHI_MEDIA_DIR", str(restored_media))
    with TestClient(app) as restored_client:
        tasks = restored_client.get("/api/tasks").json()
        assert any(t["id"] == task["id"] and t["title"] == "Verify backup restore" for t in tasks)
        assert restored_client.get("/api/settings").json()["language"] == "en"
        downloaded = restored_client.get(att["file_url"])
        assert downloaded.status_code == 200
        assert downloaded.content == photo_bytes
