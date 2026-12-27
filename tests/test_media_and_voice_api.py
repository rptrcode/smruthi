"""API tests for Smruthi media attachments, voice notes, and local transcription."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def env_and_client(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> tuple[Path, TestClient]:
    db_file = tmp_path / "test_smruthi_media.db"
    media_dir = tmp_path / "media"
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(db_file))
    monkeypatch.setenv("SMRUTHI_MEDIA_DIR", str(media_dir))
    monkeypatch.setenv("SMRUTHI_TRANSCRIPTION_BACKEND", "stub")
    with TestClient(app) as test_client:
        yield media_dir, test_client


def test_photo_attachment_upload_idempotent_retry_stream_and_delete(
    env_and_client: tuple[Path, TestClient],
) -> None:
    media_dir, client = env_and_client
    task = client.post("/api/tasks", json={"title": "Take receipt photo"}).json()
    fake_jpg = b"\xff\xd8\xff\xe0FAKEJPEGDATA"

    first = client.post(
        "/api/media/upload",
        data={
            "entity_type": "task",
            "entity_id": task["id"],
            "caption": "Receipt",
            "client_ref": "retry-key-1",
        },
        files={"file": ("receipt.jpg", fake_jpg, "image/jpeg")},
    )
    assert first.status_code == 201
    att = first.json()
    assert att["media_type"] == "PHOTO"
    assert att["entity_type"] == "task"
    assert att["entity_id"] == task["id"]
    assert att["size_bytes"] == len(fake_jpg)

    # Retrying with same client_ref returns the original record without duplicating
    retry = client.post(
        "/api/media/upload",
        data={
            "entity_type": "task",
            "entity_id": task["id"],
            "caption": "Receipt",
            "client_ref": "retry-key-1",
        },
        files={"file": ("receipt.jpg", fake_jpg, "image/jpeg")},
    )
    assert retry.status_code == 201
    assert retry.json()["id"] == att["id"]

    listed = client.get("/api/media", params={"entity_type": "task", "entity_id": task["id"]}).json()
    assert [a["id"] for a in listed] == [att["id"]]

    streamed = client.get(att["file_url"])
    assert streamed.status_code == 200
    assert streamed.content == fake_jpg

    stored_files = list((media_dir / "attachments").glob("*"))
    assert len(stored_files) == 1

    # Delete removes both DB row and disk file
    assert client.delete(f"/api/media/{att['id']}").status_code == 204
    assert client.get(att["file_url"]).status_code == 404
    assert list((media_dir / "attachments").glob("*")) == []


def test_voice_note_save_transcribe_edit_and_promote(
    env_and_client: tuple[Path, TestClient],
) -> None:
    _, client = env_and_client
    fake_audio = b"OggS" + b"\x00" * 2048

    created = client.post(
        "/api/voice-notes",
        data={"duration_seconds": "12.5", "client_ref": "voice-ref-1"},
        files={"file": ("idea.ogg", fake_audio, "audio/ogg")},
    )
    assert created.status_code == 201
    vn_id = created.json()["id"]

    # BackgroundTasks run inside TestClient before returning, so transcript is ready
    fetched = client.get(f"/api/voice-notes/{vn_id}").json()
    assert fetched["status"] == "ready"
    assert fetched["transcript"]
    assert fetched["effective_transcript"] == fetched["transcript"]

    # Audio is downloadable
    audio_resp = client.get(fetched["audio_url"])
    assert audio_resp.status_code == 200
    assert audio_resp.content == fake_audio

    # Edit transcript before saving to Journal / Task
    edited = client.put(
        f"/api/voice-notes/{vn_id}",
        json={"edited_transcript": "Buy filter coffee powder and review Phase 4."},
    ).json()
    assert edited["effective_transcript"] == "Buy filter coffee powder and review Phase 4."

    # Promote to Journal entry
    to_journal = client.post(
        f"/api/voice-notes/{vn_id}/to-journal",
        json={"journal_id": "daily", "title": "Coffee & Phase 4", "tags": ["voice", "idea"]},
    )
    assert to_journal.status_code == 200
    entry_id = to_journal.json()["created_id"]
    assert to_journal.json()["voice_note"]["linked_entry_id"] == entry_id
    entry = client.get(f"/api/journal/entries/{entry_id}").json()
    assert entry["body"] == "Buy filter coffee powder and review Phase 4."

    # Promote to Task (inherits linked_entry_id as source_entry_id)
    to_task = client.post(
        f"/api/voice-notes/{vn_id}/to-task",
        json={"title": "Buy filter coffee powder", "priority": 2},
    )
    assert to_task.status_code == 200
    task_id = to_task.json()["created_id"]
    task = client.get(f"/api/tasks/{task_id}").json()
    assert task["source_entry_id"] == entry_id
    assert task["priority"] == 2


def test_voice_note_keeps_audio_on_transcription_failure_and_recovers_on_retry(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    db_file = tmp_path / "fail_voice.db"
    media_dir = tmp_path / "media_fail"
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(db_file))
    monkeypatch.setenv("SMRUTHI_MEDIA_DIR", str(media_dir))
    monkeypatch.setenv("SMRUTHI_TRANSCRIPTION_BACKEND", "fail")

    fake_audio = b"RIFF" + b"\x01" * 1024
    with TestClient(app) as client:
        created = client.post(
            "/api/voice-notes",
            files={"file": ("memo.wav", fake_audio, "audio/wav")},
        )
        assert created.status_code == 201
        vn_id = created.json()["id"]

        failed = client.get(f"/api/voice-notes/{vn_id}").json()
        assert failed["status"] == "failed"
        assert "Simulated transcription failure" in failed["error_message"]

        # Audio file is still preserved and downloadable despite failure
        audio_resp = client.get(failed["audio_url"])
        assert audio_resp.status_code == 200
        assert audio_resp.content == fake_audio

    # Switch backend to stub and retry transcription on the preserved audio
    monkeypatch.setenv("SMRUTHI_TRANSCRIPTION_BACKEND", "stub")
    with TestClient(app) as client:
        retried = client.post(f"/api/voice-notes/{vn_id}/retry")
        assert retried.status_code == 200
        assert retried.json()["status"] == "pending"
        assert retried.json()["error_message"] is None

        # BackgroundTasks run inside TestClient before returning, so transcript is ready on GET
        recovered = client.get(f"/api/voice-notes/{vn_id}").json()
        assert recovered["status"] == "ready"
        assert recovered["error_message"] is None
        assert recovered["transcript"]


def test_faster_whisper_transcriber_caches_loaded_model(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    import sys
    import types

    from app.modules.media import transcriber as tx_mod

    tx_mod._MODEL_CACHE.clear()
    load_calls: list[tuple[str, str, str]] = []

    class _FakeSeg:
        def __init__(self, text: str) -> None:
            self.text = text

    class _FakeWhisperModel:
        def __init__(self, model_name: str, device: str = "auto", compute_type: str = "int8") -> None:
            load_calls.append((model_name, device, compute_type))

        def transcribe(self, path: str, language: str | None = None):
            return [_FakeSeg("hello"), _FakeSeg("world")], None

    fake_module = types.ModuleType("faster_whisper")
    fake_module.WhisperModel = _FakeWhisperModel  # type: ignore[attr-defined]
    monkeypatch.setitem(sys.modules, "faster_whisper", fake_module)

    audio = tmp_path / "sample.wav"
    audio.write_bytes(b"RIFF")

    first = tx_mod.FasterWhisperTranscriber(model="base")
    second = tx_mod.FasterWhisperTranscriber(model="base")
    assert first.transcribe(audio) == "hello world"
    assert second.transcribe(audio) == "hello world"
    assert load_calls == [("base", "auto", "int8")]
    tx_mod._MODEL_CACHE.clear()
