"""Safe local disk storage for uploaded media attachments and voice recordings."""

from __future__ import annotations

import re
from pathlib import Path

from app.core.exceptions import ConflictError

_SAFE_EXT_RE = re.compile(r"^\.[a-zA-Z0-9]{1,8}$")


def _safe_extension(filename: str, fallback: str) -> str:
    ext = Path(filename).suffix.lower()
    return ext if _SAFE_EXT_RE.match(ext) else fallback


class LocalMediaStorage:
    """Persist media files under a configured root directory using UUID-safe paths."""

    def __init__(self, media_dir: Path, *, max_upload_mb: int = 25) -> None:
        self._root = media_dir.expanduser().resolve()
        self._max_bytes = max(1, max_upload_mb) * 1024 * 1024

    @property
    def root(self) -> Path:
        return self._root

    def save_bytes(
        self,
        *,
        subdir: str,
        file_id: str,
        original_filename: str,
        data: bytes,
        default_ext: str = ".bin",
    ) -> tuple[str, int]:
        if not data:
            raise ConflictError("Uploaded file is empty.")
        if len(data) > self._max_bytes:
            raise ConflictError(
                f"File exceeds maximum allowed size ({self._max_bytes // (1024 * 1024)} MB)."
            )
        ext = _safe_extension(original_filename, default_ext)
        rel_path = f"{subdir}/{file_id}{ext}"
        target = self.resolve_path(rel_path)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return rel_path, len(data)

    def resolve_path(self, rel_path: str) -> Path:
        candidate = (self._root / rel_path).resolve()
        try:
            candidate.relative_to(self._root)
        except ValueError as exc:
            raise ConflictError("Invalid storage path.") from exc
        return candidate

    def delete_file(self, rel_path: str) -> None:
        target = self.resolve_path(rel_path)
        if target.exists() and target.is_file():
            target.unlink()
