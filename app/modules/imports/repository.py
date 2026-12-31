"""Read-only Diarium SQLite adapter."""

from __future__ import annotations

import sqlite3
from collections.abc import Iterator
from pathlib import Path

from app.modules.imports.models import (
    DiariumEntry,
    DiariumEntryTag,
    DiariumEvent,
    DiariumMedia,
    DiariumTag,
)


class DiariumSqliteRepository:
    """Read the source entry table without modifying the provided database."""

    def read_entries(self, source_path: Path) -> list[DiariumEntry]:
        if not source_path.is_file():
            raise FileNotFoundError(f"Diarium database not found: {source_path}")
        resolved = source_path.resolve()
        connection = sqlite3.connect(f"file:{resolved}?mode=ro", uri=True)
        try:
            integrity = connection.execute("PRAGMA quick_check").fetchone()
            if integrity is None or integrity[0] != "ok":
                raise ValueError("Diarium SQLite quick_check did not pass")
            columns = {
                row[1] for row in connection.execute('PRAGMA table_info("Entries")')
            }
            required = {"DiaryEntryId", "Heading", "Text", "Latitude", "Longitude"}
            if not required.issubset(columns):
                missing = ", ".join(sorted(required - columns))
                raise ValueError(f"Diarium Entries table is missing required columns: {missing}")
            rows = connection.execute(
                'SELECT DiaryEntryId, Heading, Text, Latitude, Longitude FROM Entries ORDER BY DiaryEntryId'
            ).fetchall()
        finally:
            connection.close()

        return [
            DiariumEntry(
                source_id=int(row[0]),
                heading=str(row[1] or ""),
                text_html=str(row[2] or ""),
                latitude=float(row[3] or 0),
                longitude=float(row[4] or 0),
            )
            for row in rows
        ]

    def iter_media(self, source_path: Path) -> Iterator[DiariumMedia]:
        """Yield source blobs in parent-entry and attachment order without buffering all files."""
        if not source_path.is_file():
            raise FileNotFoundError(f"Diarium database not found: {source_path}")
        resolved = source_path.resolve()
        connection = sqlite3.connect(f"file:{resolved}?mode=ro", uri=True)
        connection.row_factory = sqlite3.Row
        try:
            integrity = connection.execute("PRAGMA quick_check").fetchone()
            if integrity is None or integrity[0] != "ok":
                raise ValueError("Diarium SQLite quick_check did not pass")
            columns = {row[1] for row in connection.execute('PRAGMA table_info("Media")')}
            required = {
                "DiaryMediaId",
                "Type",
                "Data",
                "Name",
                "FileEnding",
                "Index",
                "DiaryEntryId",
            }
            if not required.issubset(columns):
                missing = ", ".join(sorted(required - columns))
                raise ValueError(f"Diarium Media table is missing required columns: {missing}")
            rows = connection.execute(
                'SELECT DiaryMediaId, Type, Data, Name, FileEnding, "Index", DiaryEntryId '
                'FROM Media ORDER BY DiaryEntryId, "Index", DiaryMediaId'
            )
            for row in rows:
                ending = str(row["FileEnding"] or "").lower()
                yield DiariumMedia(
                    source_id=str(row["DiaryMediaId"]),
                    entry_source_id=int(row["DiaryEntryId"]),
                    display_order=int(row["Index"]),
                    filename=f"{row['Name'] or row['DiaryMediaId']}{ending}",
                    media_type=int(row["Type"]),
                    data=bytes(row["Data"] or b""),
                )
        finally:
            connection.close()

    def read_tags(self, source_path: Path) -> list[DiariumTag]:
        """Read Diarium tag definitions without modifying the source database."""
        if not source_path.is_file():
            raise FileNotFoundError(f"Diarium database not found: {source_path}")
        resolved = source_path.resolve()
        connection = sqlite3.connect(f"file:{resolved}?mode=ro", uri=True)
        try:
            integrity = connection.execute("PRAGMA quick_check").fetchone()
            if integrity is None or integrity[0] != "ok":
                raise ValueError("Diarium SQLite quick_check did not pass")
            columns = {row[1] for row in connection.execute('PRAGMA table_info("Tags")')}
            required = {"DiaryTagId", "Value", "Type", "Color", "Icon"}
            if not required.issubset(columns):
                missing = ", ".join(sorted(required - columns))
                raise ValueError(f"Diarium Tags table is missing required columns: {missing}")
            rows = connection.execute(
                "SELECT DiaryTagId, Value, Type, Color, Icon FROM Tags ORDER BY DiaryTagId"
            ).fetchall()
        finally:
            connection.close()
        return [
            DiariumTag(
                source_id=int(row[0]),
                name=str(row[1] or "").strip(),
                source_type=int(row[2]),
                color=str(row[3]).strip() if row[3] else None,
                icon=str(row[4]).strip() if row[4] else None,
            )
            for row in rows
        ]

    def iter_entry_tags(self, source_path: Path) -> Iterator[DiariumEntryTag]:
        """Yield entry-tag relationships and optional tracker values in stable order."""
        if not source_path.is_file():
            raise FileNotFoundError(f"Diarium database not found: {source_path}")
        resolved = source_path.resolve()
        connection = sqlite3.connect(f"file:{resolved}?mode=ro", uri=True)
        try:
            integrity = connection.execute("PRAGMA quick_check").fetchone()
            if integrity is None or integrity[0] != "ok":
                raise ValueError("Diarium SQLite quick_check did not pass")
            columns = {
                row[1] for row in connection.execute('PRAGMA table_info("EntryTags")')
            }
            required = {"DiaryEntryId", "DiaryTagId", "TrackingValue"}
            if not required.issubset(columns):
                missing = ", ".join(sorted(required - columns))
                raise ValueError(f"Diarium EntryTags table is missing required columns: {missing}")
            rows = connection.execute(
                "SELECT DiaryEntryId, DiaryTagId, TrackingValue "
                "FROM EntryTags ORDER BY DiaryEntryId, DiaryTagId"
            )
            for row in rows:
                value = str(row[2]).strip() if row[2] is not None else None
                yield DiariumEntryTag(
                    entry_source_id=int(row[0]),
                    tag_source_id=int(row[1]),
                    tracking_value=value or None,
                )
        finally:
            connection.close()

    def iter_events(self, source_path: Path) -> Iterator[DiariumEvent]:
        """Yield Diarium event rows in stable source order without changing the source."""
        if not source_path.is_file():
            raise FileNotFoundError(f"Diarium database not found: {source_path}")
        resolved = source_path.resolve()
        connection = sqlite3.connect(f"file:{resolved}?mode=ro", uri=True)
        try:
            integrity = connection.execute("PRAGMA quick_check").fetchone()
            if integrity is None or integrity[0] != "ok":
                raise ValueError("Diarium SQLite quick_check did not pass")
            columns = {row[1] for row in connection.execute('PRAGMA table_info("Events")')}
            required = {"DiaryEventId", "Type", "Content", "Tag", "DiaryEntryId"}
            if not required.issubset(columns):
                missing = ", ".join(sorted(required - columns))
                raise ValueError(f"Diarium Events table is missing required columns: {missing}")
            rows = connection.execute(
                "SELECT DiaryEventId, Type, Content, Tag, DiaryEntryId "
                "FROM Events ORDER BY DiaryEventId"
            )
            for row in rows:
                yield DiariumEvent(
                    source_id=int(row[0]), event_type=int(row[1]),
                    content=str(row[2] or "").strip(),
                    tag=str(row[3]).strip() if row[3] else None,
                    entry_source_id=int(row[4]),
                )
        finally:
            connection.close()
