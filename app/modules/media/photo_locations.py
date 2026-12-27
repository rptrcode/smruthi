"""Apply uploaded photo GPS metadata through the Journal public interface."""

import logging

from app.modules.media.interfaces import JournalPhotoLocations
from app.modules.media.models import StoredAttachment
from app.modules.media.photo_metadata import read_photo_coordinates
from app.modules.media.repository import MediaRepository
from app.modules.media.storage import LocalMediaStorage

logger = logging.getLogger(__name__)


class PhotoLocationService:
    """Coordinate photo metadata extraction and journal location updates."""

    def __init__(self, repository: MediaRepository, storage: LocalMediaStorage, journal: JournalPhotoLocations):
        self._repository = repository
        self._storage = storage
        self._journal = journal

    def apply(self, attachment: StoredAttachment) -> bool:
        """Apply one saved attachment's GPS, including on upload retry."""
        if attachment.entity_type != "journal_entry" or attachment.media_type != "PHOTO":
            return False
        path = self._storage.resolve_path(attachment.stored_path)
        try:
            coordinates = read_photo_coordinates(path.read_bytes())
        except OSError:
            logger.exception("Cannot read photo attachment %s", attachment.id)
            return False
        if coordinates is None:
            return False
        changed = self._journal.apply_photo_location(attachment.entity_id, *coordinates)
        if changed:
            logger.info("Applied photo location attachment=%s entry=%s", attachment.id, attachment.entity_id)
        return changed

    def backfill(self, entity_id: str | None = None) -> dict[str, int]:
        """Use the newest geotagged attachment per entry, deterministically."""
        attachments = self._repository.list_attachments(entity_type="journal_entry", entity_id=entity_id, media_type="PHOTO")
        seen = set()
        updated = 0
        for attachment in sorted(attachments, key=lambda item: (item.created_at, item.id), reverse=True):
            if attachment.entity_id in seen:
                continue
            path = self._storage.resolve_path(attachment.stored_path)
            try:
                coordinates = read_photo_coordinates(path.read_bytes())
            except OSError:
                logger.exception("Cannot read photo attachment %s during backfill", attachment.id)
                continue
            if coordinates is None:
                continue
            seen.add(attachment.entity_id)
            updated += self._journal.apply_photo_location(attachment.entity_id, *coordinates)
        return {"photos_scanned": len(attachments), "entries_with_gps": len(seen), "entries_updated": updated}
