"""Tests for the first table-by-table Diarium migration slice."""

from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.modules.imports.service import (
    DiariumImportService,
    DiariumMediaImportService,
    DiariumTagImportService,
    DiariumEventImportService,
)
from app.modules.imports.repository import DiariumSqliteRepository
from app.modules.journal import (
    apply_imported_entry_tags,
    create_entry,
    get_entry,
    initialize_schema,
    list_tags,
    upsert_tag_definition,
    apply_imported_weather,
)
from app.modules.journal.repository import SqliteJournalRepository
from app.modules.journal.schemas import (
    JournalEntryCreate,
    JournalEntryOut,
    JournalEntryUpdate,
    JournalTagCreate,
    JournalTagUpdate,
)
from app.modules.journal.service import JournalService
from app.modules.journal.router import _serialize_entry
from app.modules.media import get_imported_attachment, import_attachment, initialize_schema as initialize_media_schema
from app.modules.media.repository import SqliteMediaRepository
from app.modules.search.repository import SqliteSearchRepository


class JournalGateway:
    def get_entry(self, database_path: Path, entry_id: str):
        return get_entry(database_path, entry_id)

    def create_entry(self, database_path: Path, payload):
        return create_entry(database_path, payload)

    def apply_imported_weather(self, database_path: Path, entry_id: str, weather):
        return apply_imported_weather(database_path, entry_id, weather)


def test_diarium_events_weather_dry_run_apply_and_resume(tmp_path: Path) -> None:
    source_path = tmp_path / "diarium-events.sqlite"
    target_path = tmp_path / "smruthi-events.sqlite"
    entry_id = _dotnet_ticks(datetime(2022, 5, 14, 16, 20, tzinfo=timezone.utc))
    second_entry_id = _dotnet_ticks(datetime(2022, 5, 16, 16, 20, tzinfo=timezone.utc))
    missing_id = _dotnet_ticks(datetime(2022, 5, 15, 16, 20, tzinfo=timezone.utc))
    with sqlite3.connect(source_path) as connection:
        connection.execute(
            "CREATE TABLE Events (DiaryEventId INTEGER PRIMARY KEY, Type INTEGER NOT NULL, "
            "Content TEXT NOT NULL, Tag TEXT, DiaryEntryId INTEGER NOT NULL)"
        )
        connection.executemany(
            "INSERT INTO Events VALUES (?, ?, ?, ?, ?)",
            [(1, 0, "28°C", None, entry_id), (2, 0, "26 / 17 °C", "partly-cloudy-day", second_entry_id),
             (3, 0, "", None, entry_id), (4, 0, "rain", "rain", missing_id)],
        )
    initialize_schema(target_path, seed_if_empty=False)
    create_entry(target_path, JournalEntryCreate(
        id=f"diarium-{entry_id}", title="Weather day", body="Existing note", entry_date="2022-05-14"
    ))
    create_entry(target_path, JournalEntryCreate(
        id=f"diarium-{second_entry_id}", title="Second weather day", body="", entry_date="2022-05-16"
    ))
    service = DiariumEventImportService(DiariumSqliteRepository(), JournalGateway())

    preview = service.import_events(source_path=source_path, database_path=target_path)
    assert preview.source_count == 4
    assert preview.updated_entry_count == 2
    assert preview.skipped_missing_entry_count == 1
    assert preview.skipped_empty_count == 1
    assert get_entry(target_path, f"diarium-{entry_id}").body == "Existing note"
    assert get_entry(target_path, f"diarium-{entry_id}").weather is None

    applied = service.import_events(source_path=source_path, database_path=target_path, apply=True)
    assert applied.updated_entry_count == 2
    preserved_entry = get_entry(target_path, f"diarium-{entry_id}")
    assert preserved_entry.body == "Existing note"
    assert preserved_entry.weather.text == "28°C"
    imported_entry = get_entry(target_path, f"diarium-{second_entry_id}")
    assert imported_entry.weather.text == "26 / 17 °C"
    assert imported_entry.weather.condition == "partly-cloudy-day"
    serialized = _serialize_entry(imported_entry)
    assert serialized.weather is not None
    assert serialized.weather.model_dump() == {
        "text": "26 / 17 °C",
        "condition": "partly-cloudy-day",
    }
    rerun = service.import_events(source_path=source_path, database_path=target_path, apply=True)
    assert rerun.updated_entry_count == 0


class MediaGateway:
    def get_attachment_by_client_ref(self, database_path: Path, client_ref: str):
        return get_imported_attachment(database_path, client_ref)

    def import_attachment(self, **kwargs):
        return import_attachment(**kwargs)


class JournalTagGateway:
    def list_tags(self, database_path: Path):
        return list_tags(database_path)

    def upsert_tag_definition(self, database_path: Path, **kwargs):
        return upsert_tag_definition(database_path, **kwargs)

    def apply_imported_entry_tags(self, database_path: Path, entry_id: str, **kwargs):
        return apply_imported_entry_tags(database_path, entry_id, **kwargs)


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


def test_diarium_media_dry_run_apply_order_and_resume(tmp_path: Path) -> None:
    source_path = tmp_path / "diarium-media.sqlite"
    target_path = tmp_path / "smruthi-media.sqlite"
    media_dir = tmp_path / "media"
    first_id = _dotnet_ticks(datetime(2022, 5, 14, 16, 20, tzinfo=timezone.utc))
    second_id = _dotnet_ticks(datetime(2022, 5, 15, 16, 20, tzinfo=timezone.utc))
    missing_id = _dotnet_ticks(datetime(2022, 5, 16, 16, 20, tzinfo=timezone.utc))
    with sqlite3.connect(source_path) as connection:
        connection.executescript(
            """
            CREATE TABLE Media (
                DiaryMediaId TEXT PRIMARY KEY,
                Type INTEGER NOT NULL,
                Data BLOB,
                Name TEXT NOT NULL,
                FileEnding TEXT NOT NULL,
                "Index" INTEGER NOT NULL,
                DiaryEntryId INTEGER NOT NULL
            );
            """
        )
        connection.executemany(
            'INSERT INTO Media VALUES (?, 0, ?, ?, ".jpg", ?, ?)',
            [
                ("media-second", b"second", "second", 1, first_id),
                ("media-first", b"first", "first", 0, first_id),
                ("media-other-entry", b"other", "other", 0, second_id),
                ("media-missing-parent", b"missing", "missing", 0, missing_id),
            ],
        )

    initialize_schema(target_path, seed_if_empty=False)
    initialize_media_schema(target_path)
    create_entry(
        target_path,
        JournalEntryCreate(
            id=f"diarium-{first_id}", title="First", body="", entry_date="2022-05-14"
        ),
    )
    create_entry(
        target_path,
        JournalEntryCreate(
            id=f"diarium-{second_id}", title="Second", body="", entry_date="2022-05-15"
        ),
    )
    service = DiariumMediaImportService(
        DiariumSqliteRepository(), JournalGateway(), MediaGateway()
    )

    preview = service.import_media(
        source_path=source_path,
        database_path=target_path,
        media_dir=media_dir,
    )
    assert preview.source_count == 4
    assert preview.created_count == 0
    assert preview.already_present_count == 0
    assert preview.skipped_missing_entry_count == 1
    assert SqliteMediaRepository(target_path).list_attachments() == []

    applied = service.import_media(
        source_path=source_path,
        database_path=target_path,
        media_dir=media_dir,
        apply=True,
    )
    assert applied.created_count == 3
    assert applied.skipped_missing_entry_count == 1
    attachments = SqliteMediaRepository(target_path).list_attachments(
        entity_type="journal_entry", entity_id=f"diarium-{first_id}"
    )
    assert [attachment.display_order for attachment in attachments] == [0, 1]
    assert [attachment.original_filename for attachment in attachments] == [
        "first.jpg",
        "second.jpg",
    ]
    assert all((media_dir / attachment.stored_path).read_bytes() for attachment in attachments)

    rerun = service.import_media(
        source_path=source_path,
        database_path=target_path,
        media_dir=media_dir,
        apply=True,
    )
    assert rerun.created_count == 0
    assert rerun.already_present_count == 3
    assert len(SqliteMediaRepository(target_path).list_attachments()) == 3


def test_diarium_tags_and_trackers_merge_colors_and_resume(tmp_path: Path) -> None:
    source_path = tmp_path / "diarium-tags.sqlite"
    target_path = tmp_path / "smruthi-tags.sqlite"
    first_id = _dotnet_ticks(datetime(2022, 5, 14, 16, 20, tzinfo=timezone.utc))
    second_id = _dotnet_ticks(datetime(2022, 5, 15, 16, 20, tzinfo=timezone.utc))
    missing_id = _dotnet_ticks(datetime(2022, 5, 16, 16, 20, tzinfo=timezone.utc))
    with sqlite3.connect(source_path) as connection:
        connection.executescript(
            """
            CREATE TABLE Tags (
                DiaryTagId INTEGER PRIMARY KEY,
                Value TEXT NOT NULL,
                Type INTEGER NOT NULL,
                Color TEXT,
                Icon TEXT
            );
            CREATE TABLE EntryTags (
                DiaryEntryId INTEGER NOT NULL,
                DiaryTagId INTEGER NOT NULL,
                TrackingValue TEXT
            );
            """
        )
        connection.executemany(
            "INSERT INTO Tags VALUES (?, ?, ?, ?, NULL)",
            [
                (1, "Family", 0, None),
                (2, "Trips", 0, "#FF008055"),
                (3, "weight", 2, None),
            ],
        )
        connection.executemany(
            "INSERT INTO EntryTags VALUES (?, ?, ?)",
            [
                (first_id, 1, None),
                (first_id, 2, None),
                (second_id, 3, "64.50"),
                (missing_id, 1, None),
            ],
        )

    initialize_schema(target_path, seed_if_empty=False)
    create_entry(
        target_path,
        JournalEntryCreate(
            id=f"diarium-{first_id}",
            title="First",
            body="",
            entry_date="2022-05-14",
            tags=["personal"],
        ),
    )
    create_entry(
        target_path,
        JournalEntryCreate(
            id=f"diarium-{second_id}", title="Second", body="", entry_date="2022-05-15"
        ),
    )
    service = DiariumTagImportService(
        DiariumSqliteRepository(), JournalGateway(), JournalTagGateway()
    )

    preview = service.import_tags(
        source_path=source_path, database_path=target_path, apply=False
    )
    assert preview.source_tag_count == 3
    assert preview.source_relationship_count == 4
    assert preview.regular_relationship_count == 3
    assert preview.tracker_value_count == 1
    assert preview.created_tag_count == 3
    assert preview.updated_entry_count == 2
    assert preview.skipped_missing_entry_count == 1
    assert get_entry(target_path, f"diarium-{first_id}").tags == ["personal"]
    assert [tag.name for tag in list_tags(target_path)] == ["personal"]

    applied = service.import_tags(source_path=source_path, database_path=target_path, apply=True)
    assert applied.created_tag_count == 3
    assert applied.updated_entry_count == 2
    assert applied.skipped_missing_entry_count == 1
    first_entry = get_entry(target_path, f"diarium-{first_id}")
    assert first_entry is not None
    assert first_entry.tags == ["personal", "Family", "Trips"]
    second_entry = get_entry(target_path, f"diarium-{second_id}")
    assert second_entry is not None
    assert [(value.tag_name, value.value) for value in second_entry.tracker_values] == [
        ("weight", "64.50")
    ]
    trips = next(tag for tag in list_tags(target_path) if tag.name == "Trips")
    assert trips.color == "#FF008055"

    rerun = service.import_tags(source_path=source_path, database_path=target_path, apply=True)
    assert rerun.created_tag_count == 0
    assert rerun.already_present_tag_count == 3
    assert rerun.updated_entry_count == 0
    assert len(list_tags(target_path)) == 4


def test_journal_tracker_definitions_and_values_can_be_managed(tmp_path: Path) -> None:
    target_path = tmp_path / "journal-tag-management.sqlite"
    initialize_schema(target_path, seed_if_empty=False)
    service = JournalService(SqliteJournalRepository(target_path))
    color_tag = service.create_tag(
        JournalTagCreate(name="Mysuru", kind="tag", color="#FF008055")
    )
    tracker = service.create_tag(JournalTagCreate(name="weight", kind="tracker"))
    entry = service.create_entry(
        JournalEntryCreate(
            title="Morning check-in",
            body="",
            entry_date="2022-05-14",
            tags=[color_tag.name],
            tracker_values=[{"tag_id": tracker.id, "value": "64.50"}],
        )
    )
    assert entry.tags == ["Mysuru"]
    assert [(value.tag_id, value.value) for value in entry.tracker_values] == [
        (tracker.id, "64.50")
    ]
    updated = service.update_entry(
        entry.id,
        JournalEntryUpdate(
            tracker_values=[{"tag_id": tracker.id, "value": "65.10"}],
        ),
    )
    assert updated.tags == ["Mysuru"]
    assert [(value.tag_name, value.value) for value in updated.tracker_values] == [
        ("weight", "65.10")
    ]
    renamed = service.update_tag(
        color_tag.id,
        JournalTagUpdate(name="Mysuru City", color="#00AA00"),
    )
    assert renamed.name == "Mysuru City"
    assert service.get_entry(entry.id).tags == ["Mysuru City"]
    cleared = service.update_entry(entry.id, JournalEntryUpdate(tags=[]))
    assert cleared.tags == []
    service.delete_tag(tracker.id)
    assert service.get_entry(entry.id).tracker_values == []
