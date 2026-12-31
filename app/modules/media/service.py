"""Business rules for media attachments, voice notes, and local transcription."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from pathlib import Path

from app.core.exceptions import ConflictError, NotFoundError
from app.modules.journal import JournalEntryCreate, JournalService
from app.modules.media.models import StoredAttachment, VoiceNote
from app.modules.media.repository import MediaRepository
from app.modules.media.schemas import VoiceNoteToJournalRequest, VoiceNoteToTaskRequest
from app.modules.media.storage import LocalMediaStorage
from app.modules.media.photo_locations import PhotoLocationService
from app.modules.media.thumbnails import cached_thumbnail
from app.modules.media.transcriber import Transcriber
from app.modules.tasks import TaskCreate, TasksService


def _infer_media_type(content_type: str, filename: str) -> str:
    ct = content_type.lower()
    ext = Path(filename).suffix.lower()
    if ct.startswith("image/") or ext in {".jpg", ".jpeg", ".png", ".webp", ".heic"}:
        return "PHOTO"
    if ct.startswith("audio/") or ext in {".m4a", ".mp3", ".wav", ".ogg", ".webm", ".aac"}:
        return "AUDIO"
    if ct.startswith("video/") or ext in {".mp4", ".mov", ".mkv"}:
        return "VIDEO"
    if ct == "application/pdf" or ext == ".pdf":
        return "PDF"
    return "PHOTO"


class MediaService:
    """Coordinate attachment storage, voice note capture, transcription, and promotion."""

    def __init__(
        self,
        repository: MediaRepository,
        storage: LocalMediaStorage,
        transcriber: Transcriber,
        photo_locations: PhotoLocationService,
    ) -> None:
        self._repository = repository
        self._storage = storage
        self._transcriber = transcriber
        self._photo_locations = photo_locations

    # ---- Attachments ----

    def upload_attachment(
        self,
        *,
        entity_type: str,
        entity_id: str,
        filename: str,
        content_type: str,
        data: bytes,
        media_type: str | None = None,
        caption: str = "",
        client_ref: str | None = None,
        display_order: int | None = None,
    ) -> StoredAttachment:
        cleaned_ref = client_ref.strip() if client_ref and client_ref.strip() else None
        if cleaned_ref:
            existing = self._repository.get_attachment_by_client_ref(cleaned_ref)
            if existing is not None:
                if existing.entity_type == "journal_entry" and existing.media_type == "PHOTO":
                    self._photo_locations.backfill(existing.entity_id)
                return existing

        if entity_type not in {"journal_entry", "task", "record", "book"}:
            raise ConflictError("entity_type must be 'journal_entry', 'task', 'record', or 'book'.")
        if not self._repository.entity_exists(entity_type, entity_id):
            raise NotFoundError(f"{entity_type} '{entity_id}' not found.")

        resolved_media_type = media_type or _infer_media_type(content_type, filename)
        attachment_id = f"att-{uuid.uuid4().hex[:10]}"
        rel_path, size_bytes = self._storage.save_bytes(
            subdir="attachments",
            file_id=attachment_id,
            original_filename=filename or "upload.bin",
            data=data,
            default_ext=".bin",
        )
        attachment = self._repository.create_attachment(
            attachment_id=attachment_id,
            entity_type=entity_type,
            entity_id=entity_id,
            media_type=resolved_media_type,
            original_filename=filename or "upload.bin",
            content_type=content_type or "application/octet-stream",
            stored_path=rel_path,
            size_bytes=size_bytes,
            caption=caption.strip(),
            client_ref=cleaned_ref,
            display_order=display_order,
        )
        self._photo_locations.apply(attachment)
        return attachment

    def list_attachments(
        self,
        *,
        entity_type: str | None = None,
        entity_id: str | None = None,
        media_type: str | None = None,
    ) -> list[StoredAttachment]:
        return self._repository.list_attachments(
            entity_type=entity_type,
            entity_id=entity_id,
            media_type=media_type,
        )

    def get_attachment_file(self, attachment_id: str) -> tuple[StoredAttachment, Path]:
        att = self._repository.get_attachment(attachment_id)
        if not att:
            raise NotFoundError(f"Attachment '{attachment_id}' not found.")
        path = self._storage.resolve_path(att.stored_path)
        if not path.exists():
            raise NotFoundError(f"Stored file for attachment '{attachment_id}' is missing.")
        return att, path

    def delete_attachment(self, attachment_id: str) -> None:
        deleted = self._repository.delete_attachment(attachment_id)
        if not deleted:
            raise NotFoundError(f"Attachment '{attachment_id}' not found.")
        self._storage.delete_file(deleted.stored_path)
        for size in (128, 256):
            self._storage.delete_file(f"thumbnails/{Path(deleted.stored_path).stem}-{size}.jpg")

    def get_thumbnail(self, attachment_id: str, size: int) -> Path:
        """Return a cached photo preview after resolving attachment ownership."""
        attachment, source = self.get_attachment_file(attachment_id)
        if attachment.media_type != "PHOTO":
            raise ConflictError("Only photos have thumbnails")
        return cached_thumbnail(source, self._storage.root / "thumbnails", size)

    # ---- Voice Notes ----

    def create_voice_note(
        self,
        *,
        filename: str,
        content_type: str,
        data: bytes,
        duration_seconds: float | None = None,
        client_ref: str | None = None,
    ) -> tuple[VoiceNote, bool]:
        """Save audio to disk first; return (voice_note, should_transcribe)."""
        cleaned_ref = client_ref.strip() if client_ref and client_ref.strip() else None
        if cleaned_ref:
            existing = self._repository.get_voice_note_by_client_ref(cleaned_ref)
            if existing is not None:
                return existing, False

        note_id = f"vn-{uuid.uuid4().hex[:10]}"
        rel_path, size_bytes = self._storage.save_bytes(
            subdir="voice",
            file_id=note_id,
            original_filename=filename or "voice.m4a",
            data=data,
            default_ext=".m4a",
        )
        note = self._repository.create_voice_note(
            voice_note_id=note_id,
            original_filename=filename or "voice.m4a",
            content_type=content_type or "audio/mp4",
            stored_path=rel_path,
            size_bytes=size_bytes,
            duration_seconds=duration_seconds,
            client_ref=cleaned_ref,
        )
        return note, True

    def queue_retry_transcription(self, voice_note_id: str) -> VoiceNote:
        """Reset a voice note to pending so background transcription can retry cleanly."""
        note = self._repository.get_voice_note(voice_note_id)
        if not note:
            raise NotFoundError(f"Voice note '{voice_note_id}' not found.")
        updated = self._repository.update_voice_note(
            voice_note_id,
            fields={"status": "pending", "error_message": None},
        )
        assert updated is not None
        return updated

    def transcribe_voice_note(self, voice_note_id: str) -> VoiceNote:
        """Run local transcription; keep audio intact on failure."""
        note = self._repository.get_voice_note(voice_note_id)
        if not note:
            raise NotFoundError(f"Voice note '{voice_note_id}' not found.")
        self._repository.update_voice_note(
            voice_note_id, fields={"status": "processing", "error_message": None}
        )
        audio_path = self._storage.resolve_path(note.stored_path)
        try:
            transcript = self._transcriber.transcribe(audio_path)
            updated = self._repository.update_voice_note(
                voice_note_id,
                fields={"status": "ready", "transcript": transcript, "error_message": None},
            )
            assert updated is not None
            return updated
        except Exception as exc:  # noqa: BLE001
            failed = self._repository.update_voice_note(
                voice_note_id,
                fields={"status": "failed", "error_message": str(exc)},
            )
            assert failed is not None
            return failed

    def list_voice_notes(self) -> list[VoiceNote]:
        return self._repository.list_voice_notes()

    def get_voice_note(self, voice_note_id: str) -> VoiceNote:
        note = self._repository.get_voice_note(voice_note_id)
        if not note:
            raise NotFoundError(f"Voice note '{voice_note_id}' not found.")
        return note

    def get_voice_note_audio(self, voice_note_id: str) -> tuple[VoiceNote, Path]:
        note = self.get_voice_note(voice_note_id)
        path = self._storage.resolve_path(note.stored_path)
        if not path.exists():
            raise NotFoundError(f"Audio file for voice note '{voice_note_id}' is missing.")
        return note, path

    def update_transcript(self, voice_note_id: str, edited_transcript: str) -> VoiceNote:
        updated = self._repository.update_voice_note(
            voice_note_id,
            fields={"edited_transcript": edited_transcript.strip()},
        )
        if not updated:
            raise NotFoundError(f"Voice note '{voice_note_id}' not found.")
        return updated

    def promote_to_journal(
        self,
        voice_note_id: str,
        payload: VoiceNoteToJournalRequest,
        journal_service: JournalService,
    ) -> tuple[VoiceNote, str]:
        note = self.get_voice_note(voice_note_id)
        body = note.effective_transcript.strip()
        title = payload.title.strip() or (body[:72] if body else f"Voice note {note.id}")
        entry_date = payload.entry_date or date.today().isoformat()
        time_label = datetime.now().strftime("%-I:%M %p")
        entry = journal_service.create_entry(
            JournalEntryCreate(
                journal_id=payload.journal_id,
                title=title,
                body=body or title,
                entry_date=entry_date,
                time_label=time_label,
                tags=payload.tags or ["voice"],
            )
        )
        updated = self._repository.update_voice_note(
            voice_note_id, fields={"linked_entry_id": entry.id}
        )
        assert updated is not None
        return updated, entry.id

    def promote_to_task(
        self,
        voice_note_id: str,
        payload: VoiceNoteToTaskRequest,
        tasks_service: TasksService,
    ) -> tuple[VoiceNote, str]:
        note = self.get_voice_note(voice_note_id)
        transcript = note.effective_transcript.strip()
        title = payload.title.strip() or (transcript[:120] if transcript else f"Voice note {note.id}")
        task = tasks_service.create_task(
            TaskCreate(
                title=title,
                description=transcript,
                due_date=payload.due_date,
                priority=payload.priority,
                project_id=payload.project_id,
                source_entry_id=note.linked_entry_id,
            )
        )
        updated = self._repository.update_voice_note(
            voice_note_id, fields={"linked_task_id": task.id}
        )
        assert updated is not None
        return updated, task.id

    def delete_voice_note(self, voice_note_id: str) -> None:
        deleted = self._repository.delete_voice_note(voice_note_id)
        if not deleted:
            raise NotFoundError(f"Voice note '{voice_note_id}' not found.")
        self._storage.delete_file(deleted.stored_path)
