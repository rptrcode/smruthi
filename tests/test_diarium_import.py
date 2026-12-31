"""Tests for the first table-by-table Diarium migration slice."""

from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.modules.imports.service import DiariumImportService
from app.modules.imports.repository import DiariumSqliteRepository
from app.modules.journal import create_entry, get_entry, initialize_schema
from app.modules.journal.schemas import JournalEntryCreate, JournalEntryOut
from app.modules.search.repository import SqliteSearchRepository


class JournalGateway:
    def get_entry(self, database_path: Path, entry_id: str):
        return get_entry(database_path, entry_id)

    def create_entry(self, database_path: Path, payload):
        return create_entry(database_path, payload)


def _dotnet_ticks(value: datetime) -> int:
    delta = value - datetime(1, 1, 1, tzinfo=timezone.utc)
    return delta.days * 864_000_000_000 + delta.seconds * 10_000_000 + delta.microseconds * 10


def _make_source(path: Path) -> datetime:
    timestamp = datetime(2022, 5, 14, 16, 20, 38, 444440, tzinfo=timezone.utc)
    with sqlite3.connect(path) as connection:
        connection.executescript(
            """
            CREATE TABLE Entries (
                DiaryEntryId BIGINT PRIMARY KEY,
                Heading TEXT NOT NULL,
                Text TEXT NOT NULL,
                Rating INTEGER NOT NULL,
                Latitude REAL NOT NULL,
                Longitude REAL NOT NULL
            );
            """
        )
        connection.executemany(
            "INSERT INTO Entries VALUES (?, ?, ?, ?, ?, ?)",
            [
                (_dotnet_ticks(timestamp), "", "<p>First paragraph</p><p>Second &amp; third</p>", 5, 12.5, 0),
                (_dotnet_ticks(timestamp.replace(day=15)), "", "<p>Plain location</p>", 0, 0, 0),
                (_dotnet_ticks(timestamp.replace(day=16)), "", "<p></p>", 0, 12.123456, 77.654321),
            ],
        )
    return timestamp


def _make_target(path: Path) -> None:
    initialize_schema(path, seed_if_empty=False)


def test_diarium_entries_dry_run_then_apply_is_idempotent(tmp_path: Path) -> None:
    source_path = tmp_path / "diarium.sqlite"
    target_path = tmp_path / "smruthi.sqlite"
    timestamp = _make_source(source_path)
    _make_target(target_path)
    service = DiariumImportService(DiariumSqliteRepository(), JournalGateway())

    preview = service.import_entries(
        source_path=source_path,
        database_path=target_path,
        apply=False,
    )
    assert preview.source_count == 3
    assert preview.created_count == 0
    assert preview.already_present_count == 0
    assert preview.dry_run is True
    assert get_entry(target_path, f"diarium-{_dotnet_ticks(timestamp)}") is None

    applied = service.import_entries(source_path=source_path, database_path=target_path, apply=True)
    assert applied.created_count == 3
    assert applied.already_present_count == 0
    assert applied.dry_run is False

    imported = get_entry(target_path, f"diarium-{_dotnet_ticks(timestamp)}")
    assert imported is not None
    assert imported.title == "First paragraph\n\nSecond & third"
    assert imported.body == "First paragraph\n\nSecond & third"
    assert imported.entry_date == "2022-05-14"
    assert imported.time_label == "16:20:38"
    assert imported.entry_at_utc == "2022-05-14T16:20:38.444440Z"
    response = JournalEntryOut.model_validate(
        {
            "id": imported.id,
            "journal_id": imported.journal_id,
            "title": imported.title,
            "body": imported.body,
            "entry_date": imported.entry_date,
            "time_label": imported.time_label,
            "entry_at_utc": imported.entry_at_utc,
            "tags": imported.tags,
            "media": [],
        }
    )
    assert response.entry_at_utc == imported.entry_at_utc
    assert imported.location is not None
    assert imported.location.latitude == 12.5
    assert imported.location.longitude == 0
    search_hits = SqliteSearchRepository(target_path).search_group("journal", "first paragraph", 10)
    assert len(search_hits) == 1
    assert search_hits[0].entry_at_utc == imported.entry_at_utc
    with sqlite3.connect(f"file:{target_path}?mode=ro", uri=True) as connection:
        columns = {row[1] for row in connection.execute("PRAGMA table_info(journal_entries)")}
    assert "rating" not in columns

    without_location = get_entry(target_path, f"diarium-{_dotnet_ticks(timestamp.replace(day=15))}")
    assert without_location is not None
    assert without_location.location is None

    empty_source_id = _dotnet_ticks(timestamp.replace(day=16))
    empty_entry = get_entry(target_path, f"diarium-{empty_source_id}")
    assert empty_entry is not None
    assert empty_entry.body == ""
    assert empty_entry.title == "Journal entry — 2022-05-16 · 12.123456, 77.654321"
    assert empty_entry.location is not None

    rerun = service.import_entries(source_path=source_path, database_path=target_path, apply=True)
    assert rerun.created_count == 0
    assert rerun.already_present_count == 3


def test_diarium_reader_opens_source_read_only(tmp_path: Path) -> None:
    source_path = tmp_path / "diarium.sqlite"
    _make_source(source_path)

    entries = DiariumSqliteRepository().read_entries(source_path)

    assert len(entries) == 3
    with sqlite3.connect(f"file:{source_path}?mode=ro", uri=True) as connection:
        assert connection.execute("SELECT COUNT(*) FROM Entries").fetchone()[0] == 3


def test_journal_timestamp_requires_utc_and_normalizes_to_z() -> None:
    entry = JournalEntryCreate(
        title="Timestamp",
        body="UTC",
        entry_date="2022-05-14",
        entry_at_utc="2022-05-14T16:20:38Z",
    )
    assert entry.entry_at_utc == "2022-05-14T16:20:38.000000Z"

    with pytest.raises(ValidationError):
        JournalEntryCreate(
            title="Naive timestamp",
            body="Needs a timezone",
            entry_date="2022-05-14",
            entry_at_utc="2022-05-14T16:20:38",
        )

    with pytest.raises(ValidationError):
        JournalEntryCreate(
            title="Offset timestamp",
            body="Must already be UTC",
            entry_date="2022-05-14",
            entry_at_utc="2022-05-14T18:20:38+02:00",
        )
