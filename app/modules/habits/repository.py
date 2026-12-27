"""SQLite persistence for Smruthi habits and daily check-ins."""

from __future__ import annotations

import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Protocol

from app.core.database import connect
from app.core.exceptions import ConflictError
from app.modules.habits.models import Habit, HabitDayStatus

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS habits (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    color TEXT NOT NULL DEFAULT '#10b981',
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS habit_checkins (
    habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
    check_date TEXT NOT NULL,
    checked_at TEXT NOT NULL,
    PRIMARY KEY (habit_id, check_date)
);

CREATE INDEX IF NOT EXISTS idx_habit_checkins_date
    ON habit_checkins(check_date);
"""


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def initialize_schema(path: Path) -> None:
    """Create habits and check-ins tables if they do not exist."""
    with connect(path) as connection:
        connection.executescript(SCHEMA_SQL)


class HabitsRepository(Protocol):
    def list_habits(
        self,
        *,
        window_dates: list[str],
        today_iso: str | None = None,
        include_archived: bool = False,
    ) -> list[Habit]: ...
    def get_habit(
        self, habit_id: str, *, window_dates: list[str], today_iso: str | None = None
    ) -> Habit | None: ...
    def create_habit(
        self,
        *,
        name: str,
        color: str,
        window_dates: list[str],
        today_iso: str | None = None,
        habit_id: str | None = None,
    ) -> Habit: ...
    def update_habit(
        self,
        habit_id: str,
        *,
        window_dates: list[str],
        today_iso: str | None = None,
        name: str | None = None,
        color: str | None = None,
        sort_order: int | None = None,
        is_archived: bool | None = None,
    ) -> Habit | None: ...
    def delete_habit(self, habit_id: str) -> bool: ...
    def record_checkin(
        self,
        habit_id: str,
        check_date: str,
        *,
        window_dates: list[str],
        today_iso: str | None = None,
    ) -> Habit | None: ...
    def delete_checkin(
        self,
        habit_id: str,
        check_date: str,
        *,
        window_dates: list[str],
        today_iso: str | None = None,
    ) -> Habit | None: ...
    def count_checkins(self, habit_id: str, check_date: str) -> int: ...


class SqliteHabitsRepository:
    """SQLite-backed repository for habits and idempotent daily check-ins."""

    def __init__(self, path: Path) -> None:
        self._path = path

    def list_habits(
        self,
        *,
        window_dates: list[str],
        today_iso: str | None = None,
        include_archived: bool = False,
    ) -> list[Habit]:
        where_sql = "" if include_archived else "WHERE is_archived = 0"
        with connect(self._path) as conn:
            rows = conn.execute(
                f"""
                SELECT id, name, color, sort_order, is_archived, created_at
                FROM habits
                {where_sql}
                ORDER BY sort_order ASC, name COLLATE NOCASE ASC
                """
            ).fetchall()
            return self._hydrate_habits(conn, rows, window_dates, today_iso=today_iso)

    def get_habit(
        self, habit_id: str, *, window_dates: list[str], today_iso: str | None = None
    ) -> Habit | None:
        with connect(self._path) as conn:
            row = conn.execute(
                """
                SELECT id, name, color, sort_order, is_archived, created_at
                FROM habits
                WHERE id = ?
                """,
                (habit_id,),
            ).fetchone()
            if not row:
                return None
            return self._hydrate_habits(conn, [row], window_dates, today_iso=today_iso)[0]

    def create_habit(
        self,
        *,
        name: str,
        color: str,
        window_dates: list[str],
        today_iso: str | None = None,
        habit_id: str | None = None,
    ) -> Habit:
        resolved_id = habit_id or f"hab-{uuid.uuid4().hex[:10]}"
        now = _utc_now_iso()
        with connect(self._path) as conn:
            next_order = conn.execute(
                "SELECT COALESCE(MAX(sort_order), -1) + 1 FROM habits"
            ).fetchone()[0]
            try:
                conn.execute(
                    """
                    INSERT INTO habits (id, name, color, sort_order, is_archived, created_at)
                    VALUES (?, ?, ?, ?, 0, ?)
                    """,
                    (resolved_id, name, color, next_order, now),
                )
            except sqlite3.IntegrityError as exc:
                raise ConflictError(f"Habit '{name}' already exists.") from exc
        habit = self.get_habit(resolved_id, window_dates=window_dates, today_iso=today_iso)
        assert habit is not None
        return habit

    def update_habit(
        self,
        habit_id: str,
        *,
        window_dates: list[str],
        today_iso: str | None = None,
        name: str | None = None,
        color: str | None = None,
        sort_order: int | None = None,
        is_archived: bool | None = None,
    ) -> Habit | None:
        updates: list[str] = []
        params: list[object] = []
        if name is not None:
            updates.append("name = ?")
            params.append(name)
        if color is not None:
            updates.append("color = ?")
            params.append(color)
        if sort_order is not None:
            updates.append("sort_order = ?")
            params.append(sort_order)
        if is_archived is not None:
            updates.append("is_archived = ?")
            params.append(int(is_archived))

        with connect(self._path) as conn:
            exists = conn.execute("SELECT 1 FROM habits WHERE id = ?", (habit_id,)).fetchone()
            if not exists:
                return None
            if updates:
                params.append(habit_id)
                try:
                    conn.execute(
                        f"UPDATE habits SET {', '.join(updates)} WHERE id = ?",
                        params,
                    )
                except sqlite3.IntegrityError as exc:
                    raise ConflictError(f"Habit '{name}' already exists.") from exc
        return self.get_habit(habit_id, window_dates=window_dates, today_iso=today_iso)

    def delete_habit(self, habit_id: str) -> bool:
        with connect(self._path) as conn:
            cursor = conn.execute("DELETE FROM habits WHERE id = ?", (habit_id,))
        return cursor.rowcount > 0

    def record_checkin(
        self,
        habit_id: str,
        check_date: str,
        *,
        window_dates: list[str],
        today_iso: str | None = None,
    ) -> Habit | None:
        now = _utc_now_iso()
        with connect(self._path) as conn:
            exists = conn.execute("SELECT 1 FROM habits WHERE id = ?", (habit_id,)).fetchone()
            if not exists:
                return None
            conn.execute(
                """
                INSERT OR IGNORE INTO habit_checkins (habit_id, check_date, checked_at)
                VALUES (?, ?, ?)
                """,
                (habit_id, check_date, now),
            )
        return self.get_habit(habit_id, window_dates=window_dates, today_iso=today_iso)

    def delete_checkin(
        self,
        habit_id: str,
        check_date: str,
        *,
        window_dates: list[str],
        today_iso: str | None = None,
    ) -> Habit | None:
        with connect(self._path) as conn:
            exists = conn.execute("SELECT 1 FROM habits WHERE id = ?", (habit_id,)).fetchone()
            if not exists:
                return None
            conn.execute(
                "DELETE FROM habit_checkins WHERE habit_id = ? AND check_date = ?",
                (habit_id, check_date),
            )
        return self.get_habit(habit_id, window_dates=window_dates, today_iso=today_iso)

    def count_checkins(self, habit_id: str, check_date: str) -> int:
        with connect(self._path) as conn:
            row = conn.execute(
                "SELECT COUNT(*) FROM habit_checkins WHERE habit_id = ? AND check_date = ?",
                (habit_id, check_date),
            ).fetchone()
        return int(row[0])

    def _hydrate_habits(
        self,
        conn: sqlite3.Connection,
        rows: list[sqlite3.Row],
        window_dates: list[str],
        *,
        today_iso: str | None = None,
    ) -> list[Habit]:
        if not rows:
            return []
        habit_ids = [row["id"] for row in rows]
        id_placeholders = ",".join("?" for _ in habit_ids)
        resolved_today = today_iso or (window_dates[-1] if window_dates else "")

        checkin_rows: list[sqlite3.Row] = []
        if window_dates:
            start_iso, end_iso = window_dates[0], window_dates[-1]
            if resolved_today and (resolved_today < start_iso or resolved_today > end_iso):
                checkin_rows = conn.execute(
                    f"""
                    SELECT habit_id, check_date
                    FROM habit_checkins
                    WHERE habit_id IN ({id_placeholders})
                      AND ((check_date BETWEEN ? AND ?) OR check_date = ?)
                    """,
                    [*habit_ids, start_iso, end_iso, resolved_today],
                ).fetchall()
            else:
                checkin_rows = conn.execute(
                    f"""
                    SELECT habit_id, check_date
                    FROM habit_checkins
                    WHERE habit_id IN ({id_placeholders})
                      AND check_date BETWEEN ? AND ?
                    """,
                    [*habit_ids, start_iso, end_iso],
                ).fetchall()
        elif resolved_today:
            checkin_rows = conn.execute(
                f"""
                SELECT habit_id, check_date
                FROM habit_checkins
                WHERE habit_id IN ({id_placeholders})
                  AND check_date = ?
                """,
                [*habit_ids, resolved_today],
            ).fetchall()

        completed_by_habit: dict[str, set[str]] = {}
        for cr in checkin_rows:
            completed_by_habit.setdefault(cr["habit_id"], set()).add(cr["check_date"])

        result: list[Habit] = []
        for row in rows:
            done_dates = completed_by_habit.get(row["id"], set())
            days = [HabitDayStatus(date=d, completed=(d in done_dates)) for d in window_dates]
            result.append(
                Habit(
                    id=row["id"],
                    name=row["name"],
                    color=row["color"],
                    sort_order=int(row["sort_order"]),
                    is_archived=bool(row["is_archived"]),
                    created_at=row["created_at"],
                    days=days,
                    checked_today=(resolved_today in done_dates),
                )
            )
        return result
