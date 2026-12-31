"""Atomic SQLite, media, and user-settings archive snapshot and restore service."""

from __future__ import annotations

import hashlib
import json
import shutil
import sqlite3
import subprocess
import tarfile
import tempfile
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path


@dataclass(frozen=True)
class SnapshotResult:
    archive_path: Path
    created_at: str
    db_sha256: str
    media_file_count: int
    settings_included: bool
    encrypted: bool
    size_bytes: int


@dataclass(frozen=True)
class BackupStatus:
    backup_dir: str
    snapshot_count: int
    latest_snapshot: str | None
    latest_created_at: str | None
    latest_size_bytes: int | None
    age_encryption_configured: bool


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def create_snapshot(
    *,
    db_path: Path,
    media_dir: Path,
    user_settings_path: Path,
    backup_dir: Path,
    age_recipient: str | None = None,
) -> SnapshotResult:
    """Create a versioned archive of SQLite, media, and user preferences."""
    if not db_path.exists():
        raise FileNotFoundError(f"Database file not found: {db_path}")

    backup_dir.mkdir(parents=True, exist_ok=True)
    now = datetime.now(timezone.utc).replace(microsecond=0)
    stamp = now.strftime("%Y%m%dT%H%M%SZ")
    base_name = f"smruthi-backup-{stamp}.tar.gz"

    with tempfile.TemporaryDirectory(prefix="smruthi_snap_") as tmp:
        stage = Path(tmp)
        staged_db = stage / "smruthi_core.db"

        # Atomic online SQLite backup (safe while the server is running)
        with sqlite3.connect(db_path) as src, sqlite3.connect(staged_db) as dst:
            src.backup(dst)

        db_sha = _sha256_file(staged_db)
        staged_settings: Path | None = None
        settings_sha: str | None = None
        if user_settings_path.exists():
            staged_settings = stage / "user-settings.yaml"
            shutil.copy2(user_settings_path, staged_settings)
            settings_sha = _sha256_file(staged_settings)
        media_files: list[Path] = []
        if media_dir.exists():
            media_files = sorted(p for p in media_dir.rglob("*") if p.is_file())

        manifest = {
            "app": "smruthi-journal",
            "version": 2,
            "created_at": now.isoformat(),
            "db_filename": "smruthi_core.db",
            "db_sha256": db_sha,
            "settings_filename": "user-settings.yaml" if staged_settings else None,
            "settings_sha256": settings_sha,
            "media_files": [
                {
                    "path": p.relative_to(media_dir).as_posix(),
                    "sha256": _sha256_file(p),
                    "size_bytes": p.stat().st_size,
                }
                for p in media_files
            ],
        }
        manifest_path = stage / "manifest.json"
        manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

        tar_path = stage / base_name
        with tarfile.open(tar_path, "w:gz") as tar:
            tar.add(manifest_path, arcname="manifest.json")
            tar.add(staged_db, arcname="smruthi_core.db")
            if staged_settings is not None:
                tar.add(staged_settings, arcname="user-settings.yaml")
            for media_file in media_files:
                rel = media_file.relative_to(media_dir).as_posix()
                tar.add(media_file, arcname=f"media/{rel}")

        encrypted = False
        if age_recipient:
            final_path = backup_dir / f"{base_name}.age"
            subprocess.run(
                ["age", "-r", age_recipient, "-o", str(final_path), str(tar_path)],
                check=True,
            )
            encrypted = True
        else:
            final_path = backup_dir / base_name
            shutil.copy2(tar_path, final_path)

    return SnapshotResult(
        archive_path=final_path,
        created_at=now.isoformat(),
        db_sha256=db_sha,
        media_file_count=len(media_files),
        settings_included=staged_settings is not None,
        encrypted=encrypted,
        size_bytes=final_path.stat().st_size,
    )


def restore_snapshot(
    *,
    archive_path: Path,
    target_db_path: Path,
    target_media_dir: Path,
    target_user_settings_path: Path | None = None,
    age_identity: Path | None = None,
) -> dict[str, object]:
    """Restore a snapshot archive and verify the database, media, and settings checksums."""
    if not archive_path.exists():
        raise FileNotFoundError(f"Snapshot archive not found: {archive_path}")

    with tempfile.TemporaryDirectory(prefix="smruthi_restore_") as tmp:
        stage = Path(tmp)
        tar_source = archive_path
        if archive_path.name.endswith(".age"):
            if age_identity is None:
                raise ValueError("age_identity key file is required to decrypt .age snapshots.")
            tar_source = stage / "decrypted.tar.gz"
            subprocess.run(
                ["age", "-d", "-i", str(age_identity), "-o", str(tar_source), str(archive_path)],
                check=True,
            )

        extract_dir = stage / "extracted"
        extract_dir.mkdir()
        with tarfile.open(tar_source, "r:gz") as tar:
            for member in tar.getmembers():
                dest = (extract_dir / member.name).resolve()
                dest.relative_to(extract_dir.resolve())
            tar.extractall(extract_dir, filter="data")

        manifest = json.loads((extract_dir / "manifest.json").read_text(encoding="utf-8"))
        restored_db = extract_dir / manifest["db_filename"]
        if _sha256_file(restored_db) != manifest["db_sha256"]:
            raise ValueError("Restored SQLite checksum mismatch!")

        target_db_path.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(restored_db, target_db_path)

        settings_target = target_user_settings_path or target_db_path.parent / "user-settings.yaml"
        settings_filename = manifest.get("settings_filename")
        if settings_filename:
            restored_settings = extract_dir / str(settings_filename)
            if _sha256_file(restored_settings) != manifest["settings_sha256"]:
                raise ValueError("Restored user settings checksum mismatch!")
            settings_target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(restored_settings, settings_target)
        else:
            settings_target.unlink(missing_ok=True)

        target_media_dir.mkdir(parents=True, exist_ok=True)
        extracted_media_root = extract_dir / "media"
        for item in manifest.get("media_files", []):
            rel = item["path"]
            src_media = extracted_media_root / rel
            if _sha256_file(src_media) != item["sha256"]:
                raise ValueError(f"Restored media checksum mismatch for {rel}!")
            dst_media = (target_media_dir / rel).resolve()
            dst_media.relative_to(target_media_dir.resolve())
            dst_media.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src_media, dst_media)

        return manifest


def get_backup_status(*, backup_dir: Path, age_recipient: str | None) -> BackupStatus:
    """Inspect local backup directory and report latest snapshot metadata."""
    if not backup_dir.exists():
        return BackupStatus(
            backup_dir=str(backup_dir),
            snapshot_count=0,
            latest_snapshot=None,
            latest_created_at=None,
            latest_size_bytes=None,
            age_encryption_configured=bool(age_recipient),
        )
    archives = sorted(
        [
            p
            for p in backup_dir.iterdir()
            if p.is_file()
            and (p.name.endswith(".tar.gz") or p.name.endswith(".tar.gz.age"))
        ],
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )
    latest = archives[0] if archives else None
    latest_ts = (
        datetime.fromtimestamp(latest.stat().st_mtime, tz=timezone.utc)
        .replace(microsecond=0)
        .isoformat()
        if latest
        else None
    )
    return BackupStatus(
        backup_dir=str(backup_dir),
        snapshot_count=len(archives),
        latest_snapshot=latest.name if latest else None,
        latest_created_at=latest_ts,
        latest_size_bytes=latest.stat().st_size if latest else None,
        age_encryption_configured=bool(age_recipient),
    )
