"""Host-only CLI for creating and restoring Smruthi SQLite + media snapshots."""

from __future__ import annotations

import argparse
from pathlib import Path

from app.core.config import load_config
from app.modules.backups.service import create_snapshot, restore_snapshot


def main() -> int:
    parser = argparse.ArgumentParser(description="Smruthi local backup & restore CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    snap_cmd = sub.add_parser("snapshot", help="Create a SQLite + media archive snapshot")
    snap_cmd.add_argument("--output-dir", type=Path, default=None)

    rest_cmd = sub.add_parser("restore", help="Restore a snapshot into an isolated target")
    rest_cmd.add_argument("archive", type=Path)
    rest_cmd.add_argument("--target-db", type=Path, required=True)
    rest_cmd.add_argument("--target-media-dir", type=Path, required=True)
    rest_cmd.add_argument("--age-identity", type=Path, default=None)

    args = parser.parse_args()
    config = load_config()

    if args.command == "snapshot":
        result = create_snapshot(
            db_path=config.storage.db_path,
            media_dir=config.storage.media_dir,
            user_settings_path=config.storage.db_path.parent / "user-settings.yaml",
            backup_dir=args.output_dir or config.backup.dir,
            age_recipient=config.backup.age_recipient,
        )
        print(
            f"Snapshot created: {result.archive_path} "
            f"({result.size_bytes} bytes, {result.media_file_count} media files, "
            f"settings_included={result.settings_included}, encrypted={result.encrypted})"
        )
        return 0

    manifest = restore_snapshot(
        archive_path=args.archive,
        target_db_path=args.target_db,
        target_media_dir=args.target_media_dir,
        age_identity=args.age_identity,
    )
    print(
        f"Restored snapshot from {manifest['created_at']} "
        f"({len(manifest.get('media_files', []))} media files verified)."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
