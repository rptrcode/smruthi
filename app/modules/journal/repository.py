"""SQLite persistence for Smruthi journal books, entries, and media."""

from __future__ import annotations

import json
import uuid
from pathlib import Path

from app.core.database import connect
from app.modules.journal.models import (
    EntryLocation,
    EntryStatus,
    JournalBook,
    JournalEntry,
    JournalTag,
    JournalTagKind,
    JournalTrackerValue,
    JournalWeather,
    MediaAttachment,
)

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS journal_books (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS journal_entries (
    id TEXT PRIMARY KEY,
    journal_id TEXT NOT NULL REFERENCES journal_books(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    entry_date TEXT NOT NULL,
    time_label TEXT NOT NULL,
    entry_at_utc TEXT,
    tags_json TEXT NOT NULL DEFAULT '[]',
    location_place TEXT,
    location_region TEXT,
    location_lat REAL,
    location_lng REAL,
    weather_json TEXT,
    created_seq INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS journal_tags (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE,
    kind TEXT NOT NULL CHECK (kind IN ('tag', 'tracker')),
    color TEXT
);

CREATE TABLE IF NOT EXISTS journal_entry_tracker_values (
    entry_id TEXT NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
    tag_id TEXT NOT NULL REFERENCES journal_tags(id) ON DELETE CASCADE,
    value TEXT NOT NULL,
    PRIMARY KEY (entry_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_journal_tracker_values_tag
    ON journal_entry_tracker_values(tag_id, entry_id);

CREATE TABLE IF NOT EXISTS journal_trash (
    entry_id TEXT PRIMARY KEY NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
    trashed_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS journal_media (
    id TEXT PRIMARY KEY,
    entry_id TEXT NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
    media_type TEXT NOT NULL,
    caption TEXT NOT NULL DEFAULT '',
    artwork TEXT NOT NULL DEFAULT 'SPA_SUNSET',
    duration_or_size TEXT
);

CREATE INDEX IF NOT EXISTS idx_journal_entries_date
    ON journal_entries(entry_date DESC, created_seq DESC);
CREATE INDEX IF NOT EXISTS idx_journal_media_entry
    ON journal_media(entry_id);
"""

STARTER_BOOKS = (
    ("daily", "Daily Journal", "Reflections, gratitude & milestones"),
    ("books", "Books", "Reading notes & highlights"),
)

STARTER_ENTRIES: list[dict[str, object]] = [
    {
        "id": "e-1",
        "journal_id": "daily",
        "title": "Today was all about self-care.",
        "body": "Took a quiet afternoon break, went for a long walk under the rain trees, and treated myself to filter coffee. It's so important to slow down and recharge.",
        "entry_date": "2024-06-15",
        "time_label": "2:44 PM IST",
        "tags": ["self-care", "weekend"],
        "location": ("Madikeri, Coorg", "Karnataka", 12.4244, 75.7382),
        "media": [("m-1", "PHOTO", "Poolside sunset", "SPA_SUNSET", None)],
    },
    {
        "id": "e-2",
        "journal_id": "daily",
        "title": "Celebrated a big project win at work today with the team.",
        "body": "It's so important to stop and celebrate these milestones after weeks of focused architecture work. Dinner together made it memorable.",
        "entry_date": "2024-06-14",
        "time_label": "2:44 PM IST",
        "tags": ["work", "milestone"],
        "location": ("Indiranagar, Bengaluru", "Karnataka", 12.9716, 77.5946),
        "media": [],
    },
    {
        "id": "e-3",
        "journal_id": "daily",
        "title": "Sat down today to set some personal goals for the next six months.",
        "body": "From advancing in my career to improving my physical consistency and reading two books a month. Keeping the plan small and repeatable.",
        "entry_date": "2024-06-10",
        "time_label": "2:44 PM IST",
        "tags": ["goals", "planning"],
        "location": ("Indiranagar, Bengaluru", "Karnataka", 12.9716, 77.5946),
        "media": [("m-2", "PDF", "6-Month Plan.pdf", "DOC_SLATE", "4 pages")],
    },
    {
        "id": "e-4",
        "journal_id": "daily",
        "title": "Change is on the horizon with a new learning direction.",
        "body": "While big shifts can feel daunting, I'm trying to embrace curiosity and build one small habit at a time.",
        "entry_date": "2024-06-08",
        "time_label": "2:43 PM IST",
        "tags": ["reflection"],
        "location": ("Chamundi Hills, Mysuru", "Karnataka", 12.2958, 76.6394),
        "media": [("m-3", "AUDIO", "Morning Voice Memo", "VOICE_WAVE", "02:14")],
    },
    {
        "id": "e-5",
        "journal_id": "daily",
        "title": "Dived into a documentary about underwater ecosystems tonight.",
        "body": "It's fascinating to learn about the complexities of coral reefs and bioluminescence in the deep ocean.",
        "entry_date": "2024-06-06",
        "time_label": "2:42 PM IST",
        "tags": ["learning", "nature"],
        "location": ("Indiranagar, Bengaluru", "Karnataka", 12.9716, 77.5946),
        "media": [("m-4", "VIDEO", "Reef Clip Notes", "BOOK_AQUA", "01:08")],
    },
    {
        "id": "e-6",
        "journal_id": "daily",
        "title": "Early morning hike above the mist.",
        "body": "Caught the sunrise over the ridge before the clouds rolled in. Fresh mountain air resets everything.",
        "entry_date": "2024-06-01",
        "time_label": "7:15 AM IST",
        "tags": ["travel", "hike"],
        "location": ("Mullayanagiri, Chikmagalur", "Karnataka", 13.3161, 75.7720),
        "media": [("m-5", "PHOTO", "Sunrise Ridge", "MOUNTAIN_MIST", None)],
    },
    {
        "id": "e-7",
        "journal_id": "books",
        "title": "The Phoenix Project",
        "body": "Key takeaway: visualize work in progress and protect bottlenecks before optimizing downstream teams.",
        "entry_date": "2024-06-03",
        "time_label": "9:15 PM IST",
        "tags": ["books", "engineering"],
        "location": ("Indiranagar, Bengaluru", "Karnataka", 12.9716, 77.5946),
        "media": [("m-6", "PHOTO", "The Phoenix Project", "BOOK_INDIGO", None)],
    },
    {
        "id": "e-8",
        "journal_id": "books",
        "title": "Don't Make Me Think",
        "body": "Clarity beats cleverness every single time. Users scan; they rarely read instructions.",
        "entry_date": "2024-05-15",
        "time_label": "8:40 PM IST",
        "tags": ["books", "design"],
        "location": ("Vittala Temple, Hampi", "Karnataka", 15.3350, 76.4600),
        "media": [("m-7", "PHOTO", "Don't Make Me Think", "BOOK_ROSE", None)],
    },
    {
        "id": "e-9",
        "journal_id": "books",
        "title": "Hooked — Building Habit-Forming Products",
        "body": "Trigger, Action, Variable Reward, Investment. Useful lens for building positive daily habit loops too.",
        "entry_date": "2024-05-01",
        "time_label": "9:00 PM IST",
        "tags": ["books", "habits"],
        "location": ("Om Beach, Gokarna", "Karnataka", 14.5479, 74.3188),
        "media": [("m-8", "PHOTO", "Hooked", "BOOK_AMBER", None)],
    },
]


def initialize_schema(db_path: Path, *, seed_if_empty: bool = True) -> None:
    """Create journal tables and optionally seed starter data when empty."""
    with connect(db_path) as conn:
        conn.executescript(SCHEMA_SQL)
        # Keep existing local journal data while adding the canonical UTC field.
        entry_columns = {row[1] for row in conn.execute("PRAGMA table_info(journal_entries)")}
        if "entry_at_utc" not in entry_columns:
            conn.execute("ALTER TABLE journal_entries ADD COLUMN entry_at_utc TEXT")
        if "weather_json" not in entry_columns:
            conn.execute("ALTER TABLE journal_entries ADD COLUMN weather_json TEXT")
        for row in conn.execute("SELECT tags_json FROM journal_entries"):
            try:
                names = json.loads(row["tags_json"] or "[]")
            except (TypeError, json.JSONDecodeError):
                continue
            if not isinstance(names, list):
                continue
            for name in names:
                if not isinstance(name, str) or not name.strip():
                    continue
                cleaned = name.strip()
                tag_id = f"tag-{uuid.uuid5(uuid.NAMESPACE_URL, 'smruthi-journal-tag:' + cleaned.casefold()).hex[:20]}"
                conn.execute(
                    "INSERT OR IGNORE INTO journal_tags (id, name, kind, color) VALUES (?, ?, 'tag', NULL)",
                    (tag_id, cleaned),
                )
        book_count = conn.execute("SELECT COUNT(*) FROM journal_books").fetchone()[0]
        if book_count == 0:
            conn.executemany(
                "INSERT INTO journal_books (id, name, subtitle) VALUES (?, ?, ?)",
                STARTER_BOOKS,
            )
            if seed_if_empty:
                for seq, item in enumerate(STARTER_ENTRIES, start=1):
                    loc = item["location"]
                    assert isinstance(loc, tuple)
                    conn.execute(
                        """
                        INSERT INTO journal_entries (
                            id, journal_id, title, body, entry_date, time_label,
                            tags_json, location_place, location_region, location_lat,
                            location_lng, created_seq
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            item["id"],
                            item["journal_id"],
                            item["title"],
                            item["body"],
                            item["entry_date"],
                            item["time_label"],
                            json.dumps(item["tags"]),
                            loc[0],
                            loc[1],
                            loc[2],
                            loc[3],
                            seq,
                        ),
                    )
                    for media in item["media"]:  # type: ignore[union-attr]
                        conn.execute(
                            """
                            INSERT INTO journal_media (
                                id, entry_id, media_type, caption, artwork, duration_or_size
                            ) VALUES (?, ?, ?, ?, ?, ?)
                            """,
                            (media[0], item["id"], media[1], media[2], media[3], media[4]),
                        )


class SqliteJournalRepository:
    def __init__(self, db_path: Path) -> None:
        self._db_path = db_path

    def list_books(self) -> list[JournalBook]:
        with connect(self._db_path) as conn:
            rows = conn.execute(
                "SELECT id, name, subtitle FROM journal_books ORDER BY rowid ASC"
            ).fetchall()
        books = [JournalBook("all", "All Journals", "Every memory in one stream")]
        books.extend(JournalBook(r["id"], r["name"], r["subtitle"]) for r in rows)
        return books

    def book_exists(self, book_id: str) -> bool:
        with connect(self._db_path) as conn:
            row = conn.execute(
                "SELECT 1 FROM journal_books WHERE id = ?", (book_id,)
            ).fetchone()
        return row is not None

    def list_tags(self) -> list[JournalTag]:
        with connect(self._db_path) as conn:
            rows = conn.execute(
                "SELECT id, name, kind, color FROM journal_tags ORDER BY kind, name COLLATE NOCASE"
            ).fetchall()
        return [self._row_to_tag(row) for row in rows]

    def get_tag(self, tag_id: str) -> JournalTag | None:
        with connect(self._db_path) as conn:
            row = conn.execute(
                "SELECT id, name, kind, color FROM journal_tags WHERE id = ?", (tag_id,)
            ).fetchone()
        return self._row_to_tag(row) if row else None

    def get_tag_by_name(self, name: str) -> JournalTag | None:
        with connect(self._db_path) as conn:
            row = conn.execute(
                "SELECT id, name, kind, color FROM journal_tags WHERE name = ? COLLATE NOCASE",
                (name.strip(),),
            ).fetchone()
        return self._row_to_tag(row) if row else None

    def upsert_tag(self, tag: JournalTag) -> JournalTag:
        with connect(self._db_path) as conn:
            existing = conn.execute(
                "SELECT id, name, kind, color FROM journal_tags WHERE id = ?", (tag.id,)
            ).fetchone()
            by_name = conn.execute(
                "SELECT id, name, kind, color FROM journal_tags WHERE name = ? COLLATE NOCASE",
                (tag.name.strip(),),
            ).fetchone()
            if existing is not None:
                if by_name is not None and by_name["id"] != tag.id:
                    raise ValueError(f"Journal tag '{tag.name}' already belongs to another definition.")
                conn.execute(
                    "UPDATE journal_tags SET name = ?, kind = ?, color = ? WHERE id = ?",
                    (tag.name.strip(), tag.kind, tag.color, tag.id),
                )
                tag_id = tag.id
            elif by_name is not None:
                if by_name["kind"] != tag.kind:
                    raise ValueError(f"Journal tag '{tag.name}' has a different definition type.")
                conn.execute(
                    "UPDATE journal_tags SET color = COALESCE(?, color) WHERE id = ?",
                    (tag.color, by_name["id"]),
                )
                tag_id = by_name["id"]
            else:
                conn.execute(
                    "INSERT INTO journal_tags (id, name, kind, color) VALUES (?, ?, ?, ?)",
                    (tag.id, tag.name.strip(), tag.kind, tag.color),
                )
                tag_id = tag.id
            row = conn.execute(
                "SELECT id, name, kind, color FROM journal_tags WHERE id = ?", (tag_id,)
            ).fetchone()
        assert row is not None
        return self._row_to_tag(row)

    def create_tag(self, tag: JournalTag) -> JournalTag:
        with connect(self._db_path) as conn:
            conn.execute(
                "INSERT INTO journal_tags (id, name, kind, color) VALUES (?, ?, ?, ?)",
                (tag.id, tag.name.strip(), tag.kind, tag.color),
            )
        return tag

    def update_tag(self, tag: JournalTag) -> JournalTag | None:
        with connect(self._db_path) as conn:
            existing = conn.execute(
                "SELECT id, name, kind, color FROM journal_tags WHERE id = ?", (tag.id,)
            ).fetchone()
            if existing is None:
                return None
            if existing["name"].casefold() != tag.name.casefold():
                for entry_row in conn.execute("SELECT id, tags_json FROM journal_entries"):
                    try:
                        names = json.loads(entry_row["tags_json"] or "[]")
                    except (TypeError, json.JSONDecodeError):
                        continue
                    renamed = [
                        tag.name if isinstance(name, str) and name.casefold() == existing["name"].casefold() else name
                        for name in names
                    ]
                    if renamed != names:
                        conn.execute(
                            "UPDATE journal_entries SET tags_json = ? WHERE id = ?",
                            (json.dumps(renamed, ensure_ascii=False), entry_row["id"]),
                        )
            conn.execute(
                "UPDATE journal_tags SET name = ?, color = ? WHERE id = ?",
                (tag.name.strip(), tag.color, tag.id),
            )
            row = conn.execute(
                "SELECT id, name, kind, color FROM journal_tags WHERE id = ?", (tag.id,)
            ).fetchone()
        return self._row_to_tag(row) if row else None

    def delete_tag(self, tag_id: str) -> bool:
        with connect(self._db_path) as conn:
            row = conn.execute(
                "SELECT name, kind FROM journal_tags WHERE id = ?", (tag_id,)
            ).fetchone()
            if row is None:
                return False
            if row["kind"] == "tag":
                for entry_row in conn.execute("SELECT id, tags_json FROM journal_entries"):
                    try:
                        names = json.loads(entry_row["tags_json"] or "[]")
                    except (TypeError, json.JSONDecodeError):
                        continue
                    filtered = [
                        name
                        for name in names
                        if not (isinstance(name, str) and name.casefold() == row["name"].casefold())
                    ]
                    if filtered != names:
                        conn.execute(
                            "UPDATE journal_entries SET tags_json = ? WHERE id = ?",
                            (json.dumps(filtered, ensure_ascii=False), entry_row["id"]),
                        )
            conn.execute("DELETE FROM journal_tags WHERE id = ?", (tag_id,))
        return True

    def list_entries(
        self,
        *,
        book_id: str | None = None,
        query: str | None = None,
        media_type: str | None = None,
        status: EntryStatus = "active",
        limit: int | None = None,
    ) -> list[JournalEntry]:
        clauses: list[str] = []
        params: list[object] = []

        if status == "active":
            clauses.append("t.entry_id IS NULL")
        elif status == "trash":
            clauses.append("t.entry_id IS NOT NULL")

        if book_id and book_id != "all":
            clauses.append("e.journal_id = ?")
            params.append(book_id)

        if query and query.strip():
            like = f"%{query.strip().lower()}%"
            clauses.append(
                "(LOWER(e.title) LIKE ? OR LOWER(e.body) LIKE ? "
                "OR LOWER(e.tags_json) LIKE ? OR LOWER(COALESCE(e.location_place, '')) LIKE ? "
                "OR LOWER(COALESCE(e.location_region, '')) LIKE ?)"
            )
            params.extend([like] * 5)

        if media_type:
            clauses.append(
                "EXISTS (SELECT 1 FROM journal_media m WHERE m.entry_id = e.id AND m.media_type = ?)"
            )
            params.append(media_type.upper())

        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        order_sql = "t.trashed_at_ms DESC," if status == "trash" else ""
        limit_sql = "LIMIT ?" if limit is not None else ""
        if limit is not None:
            params.append(limit)
        sql = f"""
            SELECT e.*, t.trashed_at_ms
            FROM journal_entries e
            LEFT JOIN journal_trash t ON t.entry_id = e.id
            {where_sql}
            ORDER BY {order_sql} e.entry_date DESC, e.created_seq DESC
            {limit_sql}
        """

        with connect(self._db_path) as conn:
            rows = conn.execute(sql, params).fetchall()
            media_by_entry = self._load_media_map(conn, [r["id"] for r in rows])
            tracker_values_by_entry = self._load_tracker_values_map(conn, [r["id"] for r in rows])

        return [
            self._row_to_entry(
                r,
                media_by_entry.get(r["id"], []),
                tracker_values_by_entry.get(r["id"], []),
            )
            for r in rows
        ]

    def get_entry(self, entry_id: str) -> JournalEntry | None:
        with connect(self._db_path) as conn:
            row = conn.execute(
                """SELECT e.*, t.trashed_at_ms FROM journal_entries e
                   LEFT JOIN journal_trash t ON t.entry_id = e.id WHERE e.id = ?""",
                (entry_id,),
            ).fetchone()
            if row is None:
                return None
            media_by_entry = self._load_media_map(conn, [entry_id])
            tracker_values_by_entry = self._load_tracker_values_map(conn, [entry_id])
        return self._row_to_entry(
            row,
            media_by_entry.get(entry_id, []),
            tracker_values_by_entry.get(entry_id, []),
        )

    def create_entry(self, entry: JournalEntry) -> JournalEntry:
        entry_id = entry.id or f"e-{uuid.uuid4().hex[:10]}"
        saved_media: list[MediaAttachment] = []
        with connect(self._db_path) as conn:
            next_seq = (
                conn.execute("SELECT COALESCE(MAX(created_seq), 0) + 1 FROM journal_entries").fetchone()[0]
            )
            loc = entry.location
            conn.execute(
                """
                INSERT INTO journal_entries (
                    id, journal_id, title, body, entry_date, time_label, entry_at_utc,
                    tags_json, location_place, location_region, location_lat,
                    location_lng, weather_json, created_seq
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    entry_id,
                    entry.journal_id,
                    entry.title,
                    entry.body,
                    entry.entry_date,
                    entry.time_label,
                    entry.entry_at_utc,
                    json.dumps(entry.tags),
                    loc.place_name if loc else None,
                    loc.region if loc else None,
                    loc.latitude if loc else None,
                    loc.longitude if loc else None,
                    json.dumps({"text": entry.weather.text, "condition": entry.weather.condition}) if entry.weather else None,
                    next_seq,
                ),
            )
            for item in entry.media:
                media_id = item.id or f"m-{uuid.uuid4().hex[:10]}"
                conn.execute(
                    """
                    INSERT INTO journal_media (
                        id, entry_id, media_type, caption, artwork, duration_or_size
                    ) VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        media_id,
                        entry_id,
                        item.type,
                        item.caption,
                        item.artwork,
                        item.duration_or_size,
                    ),
                )
                saved_media.append(
                    MediaAttachment(
                        id=media_id,
                        type=item.type,
                        caption=item.caption,
                        artwork=item.artwork,
                        duration_or_size=item.duration_or_size,
                    )
                )
            for tracker_value in entry.tracker_values:
                conn.execute(
                    """
                    INSERT INTO journal_entry_tracker_values (entry_id, tag_id, value)
                    VALUES (?, ?, ?)
                    """,
                    (entry_id, tracker_value.tag_id, tracker_value.value),
                )
            tracker_values_by_entry = self._load_tracker_values_map(conn, [entry_id])

        return JournalEntry(
            id=entry_id,
            journal_id=entry.journal_id,
            title=entry.title,
            body=entry.body,
            entry_date=entry.entry_date,
            time_label=entry.time_label,
            entry_at_utc=entry.entry_at_utc,
            tags=entry.tags,
            media=saved_media,
            tracker_values=tracker_values_by_entry.get(entry_id, []),
            location=entry.location,
            weather=entry.weather,
        )

    def update_entry(self, entry: JournalEntry) -> JournalEntry | None:
        loc = entry.location
        with connect(self._db_path) as conn:
            cursor = conn.execute(
                """
                UPDATE journal_entries
                SET journal_id = ?,
                    title = ?,
                    body = ?,
                    entry_date = ?,
                    time_label = ?,
                    entry_at_utc = ?,
                    tags_json = ?,
                    location_place = ?,
                    location_region = ?,
                    location_lat = ?,
                    location_lng = ?,
                    weather_json = ?
                WHERE id = ? AND NOT EXISTS (
                    SELECT 1 FROM journal_trash WHERE entry_id = journal_entries.id
                )
                """,
                (
                    entry.journal_id,
                    entry.title,
                    entry.body,
                    entry.entry_date,
                    entry.time_label,
                    entry.entry_at_utc,
                    json.dumps(entry.tags),
                    loc.place_name if loc else None,
                    loc.region if loc else None,
                    loc.latitude if loc else None,
                    loc.longitude if loc else None,
                    json.dumps({"text": entry.weather.text, "condition": entry.weather.condition}) if entry.weather else None,
                    entry.id,
                ),
            )
            if cursor.rowcount == 0:
                return None
            conn.execute("DELETE FROM journal_entry_tracker_values WHERE entry_id = ?", (entry.id,))
            for tracker_value in entry.tracker_values:
                conn.execute(
                    """
                    INSERT INTO journal_entry_tracker_values (entry_id, tag_id, value)
                    VALUES (?, ?, ?)
                    """,
                    (entry.id, tracker_value.tag_id, tracker_value.value),
                )
            row = conn.execute(
                "SELECT *, NULL AS trashed_at_ms FROM journal_entries WHERE id = ?", (entry.id,)
            ).fetchone()
            media_by_entry = self._load_media_map(conn, [entry.id])
            tracker_values_by_entry = self._load_tracker_values_map(conn, [entry.id])
        return self._row_to_entry(
            row,
            media_by_entry.get(entry.id, []),
            tracker_values_by_entry.get(entry.id, []),
        )

    def trash_entry(self, entry_id: str) -> bool:
        with connect(self._db_path) as conn:
            conn.execute(
                """INSERT OR IGNORE INTO journal_trash (entry_id, trashed_at_ms)
                   SELECT id, CAST(strftime('%s', 'now') AS INTEGER) * 1000
                   FROM journal_entries WHERE id = ?""",
                (entry_id,),
            )
            return conn.execute(
                "SELECT 1 FROM journal_trash WHERE entry_id = ?", (entry_id,),
            ).fetchone() is not None

    def restore_entry(self, entry_id: str) -> bool:
        with connect(self._db_path) as conn:
            conn.execute("DELETE FROM journal_trash WHERE entry_id = ?", (entry_id,))
            return conn.execute(
                "SELECT 1 FROM journal_entries WHERE id = ?", (entry_id,),
            ).fetchone() is not None

    @staticmethod
    def _row_to_tag(row) -> JournalTag:
        return JournalTag(
            id=row["id"],
            name=row["name"],
            kind=row["kind"],
            color=row["color"],
        )

    @staticmethod
    def _load_media_map(conn, entry_ids: list[str]) -> dict[str, list[MediaAttachment]]:
        if not entry_ids:
            return {}
        placeholders = ",".join("?" for _ in entry_ids)
        rows = conn.execute(
            f"SELECT * FROM journal_media WHERE entry_id IN ({placeholders}) ORDER BY rowid ASC",
            entry_ids,
        ).fetchall()
        grouped: dict[str, list[MediaAttachment]] = {}
        for r in rows:
            grouped.setdefault(r["entry_id"], []).append(
                MediaAttachment(
                    id=r["id"],
                    type=r["media_type"],
                    caption=r["caption"],
                    artwork=r["artwork"],
                    duration_or_size=r["duration_or_size"],
                )
            )
        return grouped

    @staticmethod
    def _load_tracker_values_map(
        conn, entry_ids: list[str]
    ) -> dict[str, list[JournalTrackerValue]]:
        if not entry_ids:
            return {}
        placeholders = ",".join("?" for _ in entry_ids)
        rows = conn.execute(
            f"""
            SELECT tracker.entry_id, tracker.tag_id, tags.name, tracker.value
            FROM journal_entry_tracker_values AS tracker
            JOIN journal_tags AS tags ON tags.id = tracker.tag_id
            WHERE tracker.entry_id IN ({placeholders})
            ORDER BY tags.name COLLATE NOCASE
            """,
            entry_ids,
        ).fetchall()
        grouped: dict[str, list[JournalTrackerValue]] = {}
        for row in rows:
            grouped.setdefault(row["entry_id"], []).append(
                JournalTrackerValue(
                    tag_id=row["tag_id"],
                    tag_name=row["name"],
                    value=row["value"],
                )
            )
        return grouped

    @staticmethod
    def _row_to_entry(
        row,
        media: list[MediaAttachment],
        tracker_values: list[JournalTrackerValue] | None = None,
    ) -> JournalEntry:
        location = (
            EntryLocation(
                place_name=row["location_place"],
                region=row["location_region"] or "",
                latitude=row["location_lat"],
                longitude=row["location_lng"],
            )
            if row["location_place"] is not None
            and row["location_lat"] is not None
            and row["location_lng"] is not None
            else None
        )
        return JournalEntry(
            id=row["id"],
            journal_id=row["journal_id"],
            title=row["title"],
            body=row["body"],
            entry_date=row["entry_date"],
            time_label=row["time_label"],
            entry_at_utc=row["entry_at_utc"],
            tags=json.loads(row["tags_json"] or "[]"),
            media=media,
            tracker_values=tracker_values or [],
            location=location,
            weather=(
                JournalWeather(**json.loads(row["weather_json"]))
                if row["weather_json"] else None
            ),
            trashed_at_ms=row["trashed_at_ms"],
        )
