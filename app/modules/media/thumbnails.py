"""Cached, orientation-correct JPEG previews for media views."""

import os
import tempfile
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.exceptions import ConflictError


def cached_thumbnail(source: Path, cache: Path, size: int) -> Path:
    """Build bounded JPEG previews atomically, retaining the uploaded original."""
    if size not in (128, 256):
        raise ConflictError("Unsupported thumbnail size")
    target = cache / f"{source.stem}-{size}.jpg"
    if target.exists():
        return target
    cache.mkdir(parents=True, exist_ok=True)
    try:
        with Image.open(source) as image:
            image.thumbnail((size, size))
            preview = ImageOps.exif_transpose(image).convert("RGB")
            # Atomic replacement keeps concurrent first requests from seeing partial files.
            descriptor, temporary = tempfile.mkstemp(dir=cache, suffix=".jpg")
            try:
                with os.fdopen(descriptor, "wb") as output:
                    preview.save(output, format="JPEG", quality=65, optimize=True)
                os.replace(temporary, target)
            finally:
                if os.path.exists(temporary):
                    os.unlink(temporary)
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as error:
        raise ConflictError("Cannot generate a preview for this image") from error
    return target
