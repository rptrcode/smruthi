"""Read embedded photo coordinates without decoding or changing image pixels."""

import logging
import math
import struct
from io import BytesIO

from PIL import Image, UnidentifiedImageError

logger = logging.getLogger(__name__)


def read_photo_coordinates(data: bytes) -> tuple[float, float] | None:
    """Return validated EXIF GPS coordinates, or None for absent/invalid metadata."""
    try:
        with Image.open(BytesIO(data)) as image:
            gps = image.getexif().get_ifd(34853)
        if not gps:
            return None

        def coordinate(value: object, reference: object, positive: str, negative: str) -> float:
            if isinstance(reference, bytes):
                reference = reference.decode("ascii")
            if reference not in (positive, negative):
                raise ValueError("Invalid GPS reference")
            degrees, minutes, seconds = (float(component) for component in value)
            if not all(math.isfinite(v) for v in (degrees, minutes, seconds)):
                raise ValueError("Non-finite GPS coordinate")
            if degrees < 0 or not 0 <= minutes < 60 or not 0 <= seconds < 60:
                raise ValueError("Invalid GPS components")
            result = degrees + minutes / 60 + seconds / 3600
            return -result if reference == negative else result

        latitude = coordinate(gps[2], gps[1], "N", "S")
        longitude = coordinate(gps[4], gps[3], "E", "W")
        if abs(latitude) > 90 or abs(longitude) > 180:
            raise ValueError("GPS coordinate outside geographic bounds")
        return latitude, longitude
    except (UnidentifiedImageError, Image.DecompressionBombError):
        return None
    except (OSError, ValueError, TypeError, KeyError, IndexError, SyntaxError, struct.error, ZeroDivisionError, OverflowError):
        logger.warning("Photo has unreadable GPS metadata", exc_info=True)
        return None
