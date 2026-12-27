"""Public consumer ports for media side effects."""

from typing import Protocol


class JournalPhotoLocations(Protocol):
    def apply_photo_location(self, entry_id: str, latitude: float, longitude: float) -> bool:
        """Apply coordinates to an active entry, returning whether it changed."""
        ...
