"""Thin FastAPI router for media attachments and voice notes."""

from __future__ import annotations
from typing import Annotated

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    Query,
    Response,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse

from app.modules.journal import get_journal_service, JournalService
from app.modules.media.dependencies import get_media_service
from app.modules.media.models import StoredAttachment, VoiceNote
from app.modules.media.schemas import (
    AttachmentMediaType,
    AttachmentOut,
    EntityTypeLiteral,
    VoiceNoteOut,
    VoiceNotePromotionOut,
    VoiceNoteToJournalRequest,
    VoiceNoteToTaskRequest,
    VoiceNoteTranscriptUpdate,
)
from app.modules.media.service import MediaService
from app.modules.tasks import get_tasks_service, TasksService

router = APIRouter(prefix="/api", tags=["media"])


def _serialize_attachment(att: StoredAttachment) -> AttachmentOut:
    return AttachmentOut(
        id=att.id,
        entity_type=att.entity_type,  # type: ignore[arg-type]
        entity_id=att.entity_id,
        media_type=att.media_type,  # type: ignore[arg-type]
        original_filename=att.original_filename,
        content_type=att.content_type,
        size_bytes=att.size_bytes,
        caption=att.caption,
        client_ref=att.client_ref,
        display_order=att.display_order,
        file_url=f"/api/media/{att.id}/file",
        created_at=att.created_at,
    )


def _serialize_voice_note(note: VoiceNote) -> VoiceNoteOut:
    return VoiceNoteOut(
        id=note.id,
        original_filename=note.original_filename,
        content_type=note.content_type,
        size_bytes=note.size_bytes,
        duration_seconds=note.duration_seconds,
        status=note.status,  # type: ignore[arg-type]
        transcript=note.transcript,
        edited_transcript=note.edited_transcript,
        effective_transcript=note.effective_transcript,
        error_message=note.error_message,
        linked_entry_id=note.linked_entry_id,
        linked_task_id=note.linked_task_id,
        client_ref=note.client_ref,
        audio_url=f"/api/voice-notes/{note.id}/audio",
        created_at=note.created_at,
        updated_at=note.updated_at,
    )


# ---- Attachments ----


@router.get("/media/{attachment_id}/thumbnail")
def download_thumbnail(attachment_id: str,
                       service: Annotated[MediaService, Depends(get_media_service)],
                       size: Annotated[int, Query(ge=128, le=256)] = 128) -> FileResponse:
    """Serve a small cached JPEG through the same owner authentication as originals."""
    return FileResponse(service.get_thumbnail(attachment_id, size), media_type="image/jpeg",
                        headers={"Cache-Control": "private, max-age=86400"})


@router.post("/media/upload", response_model=AttachmentOut, status_code=status.HTTP_201_CREATED)
async def upload_attachment(
    file: UploadFile = File(...),
    entity_type: EntityTypeLiteral = Form(...),
    entity_id: str = Form(...),
    media_type: AttachmentMediaType | None = Form(default=None),
    caption: str = Form(default=""),
    client_ref: str | None = Form(default=None),
    service: MediaService = Depends(get_media_service),
) -> AttachmentOut:
    data = await file.read()
    saved = service.upload_attachment(
        entity_type=entity_type,
        entity_id=entity_id,
        filename=file.filename or "upload.bin",
        content_type=file.content_type or "application/octet-stream",
        data=data,
        media_type=media_type,
        caption=caption,
        client_ref=client_ref,
    )
    return _serialize_attachment(saved)


@router.get("/media", response_model=list[AttachmentOut])
def list_attachments(
    entity_type: EntityTypeLiteral | None = Query(default=None),
    entity_id: str | None = Query(default=None),
    media_type: AttachmentMediaType | None = Query(default=None),
    service: MediaService = Depends(get_media_service),
) -> list[AttachmentOut]:
    items = service.list_attachments(
        entity_type=entity_type,
        entity_id=entity_id,
        media_type=media_type,
    )
    return [_serialize_attachment(a) for a in items]


@router.get("/media/{attachment_id}/file")
def download_attachment(
    attachment_id: str,
    service: MediaService = Depends(get_media_service),
) -> FileResponse:
    att, path = service.get_attachment_file(attachment_id)
    return FileResponse(
        path=path,
        media_type=att.content_type,
        filename=att.original_filename,
    )


@router.delete("/media/{attachment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_attachment(
    attachment_id: str,
    service: MediaService = Depends(get_media_service),
) -> Response:
    service.delete_attachment(attachment_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---- Voice Notes ----


@router.post("/voice-notes", response_model=VoiceNoteOut, status_code=status.HTTP_201_CREATED)
async def upload_voice_note(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    duration_seconds: float | None = Form(default=None),
    client_ref: str | None = Form(default=None),
    service: MediaService = Depends(get_media_service),
) -> VoiceNoteOut:
    data = await file.read()
    note, should_transcribe = service.create_voice_note(
        filename=file.filename or "voice.m4a",
        content_type=file.content_type or "audio/mp4",
        data=data,
        duration_seconds=duration_seconds,
        client_ref=client_ref,
    )
    if should_transcribe:
        background_tasks.add_task(service.transcribe_voice_note, note.id)
    return _serialize_voice_note(note)


@router.get("/voice-notes", response_model=list[VoiceNoteOut])
def list_voice_notes(
    service: MediaService = Depends(get_media_service),
) -> list[VoiceNoteOut]:
    return [_serialize_voice_note(n) for n in service.list_voice_notes()]


@router.get("/voice-notes/{voice_note_id}", response_model=VoiceNoteOut)
def get_voice_note(
    voice_note_id: str,
    service: MediaService = Depends(get_media_service),
) -> VoiceNoteOut:
    return _serialize_voice_note(service.get_voice_note(voice_note_id))


@router.get("/voice-notes/{voice_note_id}/audio")
def download_voice_note_audio(
    voice_note_id: str,
    service: MediaService = Depends(get_media_service),
) -> FileResponse:
    note, path = service.get_voice_note_audio(voice_note_id)
    return FileResponse(
        path=path,
        media_type=note.content_type,
        filename=note.original_filename,
    )


@router.put("/voice-notes/{voice_note_id}", response_model=VoiceNoteOut)
def update_voice_note_transcript(
    voice_note_id: str,
    payload: VoiceNoteTranscriptUpdate,
    service: MediaService = Depends(get_media_service),
) -> VoiceNoteOut:
    return _serialize_voice_note(
        service.update_transcript(voice_note_id, payload.edited_transcript)
    )


@router.post("/voice-notes/{voice_note_id}/retry", response_model=VoiceNoteOut)
def retry_voice_note_transcription(
    voice_note_id: str,
    background_tasks: BackgroundTasks,
    service: MediaService = Depends(get_media_service),
) -> VoiceNoteOut:
    queued = service.queue_retry_transcription(voice_note_id)
    background_tasks.add_task(service.transcribe_voice_note, queued.id)
    return _serialize_voice_note(queued)


@router.post("/voice-notes/{voice_note_id}/to-journal", response_model=VoiceNotePromotionOut)
def promote_voice_note_to_journal(
    voice_note_id: str,
    payload: VoiceNoteToJournalRequest,
    service: MediaService = Depends(get_media_service),
    journal_service: JournalService = Depends(get_journal_service),
) -> VoiceNotePromotionOut:
    note, entry_id = service.promote_to_journal(voice_note_id, payload, journal_service)
    return VoiceNotePromotionOut(voice_note=_serialize_voice_note(note), created_id=entry_id)


@router.post("/voice-notes/{voice_note_id}/to-task", response_model=VoiceNotePromotionOut)
def promote_voice_note_to_task(
    voice_note_id: str,
    payload: VoiceNoteToTaskRequest,
    service: MediaService = Depends(get_media_service),
    tasks_service: TasksService = Depends(get_tasks_service),
) -> VoiceNotePromotionOut:
    note, task_id = service.promote_to_task(voice_note_id, payload, tasks_service)
    return VoiceNotePromotionOut(voice_note=_serialize_voice_note(note), created_id=task_id)


@router.delete("/voice-notes/{voice_note_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_voice_note(
    voice_note_id: str,
    service: MediaService = Depends(get_media_service),
) -> Response:
    service.delete_voice_note(voice_note_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
