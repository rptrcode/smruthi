"""Backup status HTTP endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Request
from pydantic import BaseModel

from app.core.config import AppConfig
from app.modules.backups.service import get_backup_status

router = APIRouter(prefix="/api/backups", tags=["backups"])


class BackupStatusOut(BaseModel):
    backup_dir: str
    snapshot_count: int
    latest_snapshot: str | None = None
    latest_created_at: str | None = None
    latest_size_bytes: int | None = None
    age_encryption_configured: bool


@router.get("/status", response_model=BackupStatusOut)
def backup_status(request: Request) -> BackupStatusOut:
    """Return latest local snapshot status (read-only)."""
    config: AppConfig = request.app.state.config
    status = get_backup_status(
        backup_dir=config.backup.dir,
        age_recipient=config.backup.age_recipient,
    )
    return BackupStatusOut(
        backup_dir=status.backup_dir,
        snapshot_count=status.snapshot_count,
        latest_snapshot=status.latest_snapshot,
        latest_created_at=status.latest_created_at,
        latest_size_bytes=status.latest_size_bytes,
        age_encryption_configured=status.age_encryption_configured,
    )
