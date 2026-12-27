"""FastAPI dependency wiring for the media and voice-notes module."""

from __future__ import annotations

from fastapi import Request

from app.core.config import AppConfig
from app.modules.journal import photo_locations
from app.modules.media.photo_locations import PhotoLocationService
from app.modules.media.repository import SqliteMediaRepository
from app.modules.media.service import MediaService
from app.modules.media.storage import LocalMediaStorage
from app.modules.media.transcriber import build_transcriber


def get_media_service(request: Request) -> MediaService:
    config: AppConfig = request.app.state.config
    repository = SqliteMediaRepository(request.app.state.database_path)
    storage = LocalMediaStorage(
        config.storage.media_dir,
        max_upload_mb=config.storage.max_upload_mb,
    )
    transcriber = build_transcriber(config.transcription)
    return MediaService(repository=repository, storage=storage, transcriber=transcriber,
                        photo_locations=PhotoLocationService(repository, storage, photo_locations(request.app.state.database_path)))
