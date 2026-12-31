"""Host CLI for staged diary imports."""

from __future__ import annotations

import argparse
import logging
from pathlib import Path

from app.core.config import load_config
from app.modules.imports.dependencies import diarium_import_service
from app.modules.imports.schemas import EntryImportSummaryOut, MediaImportSummaryOut
from app.modules.journal import initialize_schema
from app.modules.media import initialize_schema as initialize_media_schema


def main() -> int:
    parser = argparse.ArgumentParser(description="Import selected Diarium tables into Smruthi")
    parser.add_argument("table", choices=("entries", "media"), help="Source table slice to process")
    parser.add_argument(
        "--source",
        type=Path,
        default=Path(__file__).resolve().parents[3] / "diarium" / "Diarium.diary",
        help="Path to the read-only Diarium SQLite database",
    )
    parser.add_argument("--database", type=Path, default=None, help="Smruthi SQLite database path")
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Write the selected slice. Without this flag the command only reports a dry run.",
    )
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(message)s")

    target_db = args.database or load_config().storage.db_path
    initialize_schema(target_db, seed_if_empty=False)
    config = load_config()
    if args.table == "entries":
        summary = diarium_import_service().import_entries(
            source_path=args.source,
            database_path=target_db,
            apply=args.apply,
        )
        result = EntryImportSummaryOut.model_validate(summary)
        verb = "Created" if args.apply else "Would create"
        logging.getLogger(__name__).info(
            "%s %d Journal entries from %s. Source rows: %d. Already present: %d. Database: %s",
            verb,
            result.created_count
            if args.apply
            else result.source_count - result.already_present_count,
            args.source,
            result.source_count,
            result.already_present_count,
            target_db,
        )
    else:
        initialize_media_schema(target_db)
        from app.modules.imports.dependencies import diarium_media_import_service

        result = MediaImportSummaryOut.model_validate(
            diarium_media_import_service().import_media(
                source_path=args.source,
                database_path=target_db,
                media_dir=config.storage.media_dir,
                apply=args.apply,
            )
        )
        verb = "Imported" if args.apply else "Would import"
        logging.getLogger(__name__).info(
            "%s %d media attachments from %s. Source rows: %d. Already present: %d. "
            "Skipped without Journal entries: %d. Database: %s. Media directory: %s",
            verb,
            result.created_count
            if args.apply
            else result.source_count
            - result.already_present_count
            - result.skipped_missing_entry_count,
            args.source,
            result.source_count,
            result.already_present_count,
            result.skipped_missing_entry_count,
            target_db,
            config.storage.media_dir,
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
