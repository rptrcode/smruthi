"""Host operation to recover Journal locations from previously uploaded photos."""

import logging

from app.core.config import load_config
from app.modules.journal import photo_locations
from app.modules.media.photo_locations import PhotoLocationService
from app.modules.media.repository import SqliteMediaRepository
from app.modules.media.storage import LocalMediaStorage


def main() -> None:
    """Backfill the configured database using original stored photos."""
    logging.basicConfig(level=logging.INFO)
    config = load_config()
    service = PhotoLocationService(
        SqliteMediaRepository(config.storage.db_path),
        LocalMediaStorage(config.storage.media_dir),
        photo_locations(config.storage.db_path),
    )
    logging.getLogger(__name__).info("Photo GPS backfill completed %s", service.backfill())


if __name__ == "__main__":
    main()
