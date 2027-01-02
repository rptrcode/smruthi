"""Pure aggregation service for the Today Command Center overview."""

from __future__ import annotations

from datetime import date

from app.modules.overview.interfaces import (
    ExpiringRecordsReader,
    JournalOverviewReader,
    ReadingBooksReader,
    TodayHabitsReader,
    TodayTasksReader,
)
from app.modules.overview.schemas import (
    TodayBookItem,
    TodayHabitItem,
    TodayJournalItem,
    TodayOverviewCounts,
    TodayOverviewOut,
    TodayRecordItem,
    TodayTaskItem,
)

MAX_TASKS = 12
MAX_RECORDS = 8
MAX_ON_THIS_DAY = 6
EXPIRING_WINDOW_DAYS = 30


def _make_snippet(body: str, limit: int = 140) -> str:
    collapsed = " ".join(body.split())
    if len(collapsed) <= limit:
        return collapsed
    return collapsed[: limit - 1].rstrip() + "…"


def _first_photo_id(entry: object) -> str | None:
    media = getattr(entry, "media", None) or []
    for item in media:
        if getattr(item, "type", None) == "PHOTO":
            photo_id = getattr(item, "id", None)
            if isinstance(photo_id, str) and photo_id:
                return photo_id
    return None


class OverviewService:
    """Compose the Today briefing from injected module-owned readers."""

    def __init__(
        self,
        *,
        tasks: TodayTasksReader,
        habits: TodayHabitsReader,
        books: ReadingBooksReader,
        records: ExpiringRecordsReader,
        journal: JournalOverviewReader,
    ) -> None:
        self._tasks = tasks
        self._habits = habits
        self._books = books
        self._records = records
        self._journal = journal

    def get_today_overview(self, *, anchor_date: date | None = None) -> TodayOverviewOut:
        """Build the Today overview snapshot for the given local date."""
        today = anchor_date or date.today()
        today_iso = today.isoformat()
        month_day = today_iso[5:]

        # 1. Tasks due today or overdue
        raw_tasks = list(
            self._tasks.list_tasks(today=today, view="today", include_completed=False)
        )
        task_summary = self._tasks.get_summary(today=today)
        tasks_out: list[TodayTaskItem] = []
        for task in raw_tasks[:MAX_TASKS]:
            due = getattr(task, "due_date", None)
            tasks_out.append(
                TodayTaskItem(
                    id=str(getattr(task, "id")),
                    title=str(getattr(task, "title")),
                    priority=int(getattr(task, "priority", 4)),
                    due_date=due,
                    reminder_time=getattr(task, "reminder_time", None),
                    project_id=getattr(task, "project_id", None),
                    is_overdue=bool(due and due < today_iso),
                )
            )

        # 2. Active habits for today
        raw_habits = list(
            self._habits.list_habits(anchor_date=today, include_archived=False)
        )
        habits_out = [
            TodayHabitItem(
                id=str(getattr(h, "id")),
                name=str(getattr(h, "name")),
                color=str(getattr(h, "color", "#14b8a6")),
                checked_today=bool(getattr(h, "checked_today", False)),
            )
            for h in raw_habits
        ]
        habits_completed = sum(1 for h in habits_out if h.checked_today)

        # 3. Books currently being read
        raw_books = list(self._books.list_books(status="reading"))
        books_out = [
            TodayBookItem(
                id=str(getattr(b, "id")),
                title=str(getattr(b, "title")),
                author=str(getattr(b, "author", "")),
                current_page=int(getattr(b, "current_page", 0)),
                total_pages=getattr(b, "total_pages", None),
                progress_percent=int(getattr(b, "progress_percent", 0)),
            )
            for b in raw_books
        ]

        # 4. Records expiring or due within 30 days
        raw_records = list(
            self._records.list_records(expiring_within_days=EXPIRING_WINDOW_DAYS)
        )
        records_out = [
            TodayRecordItem(
                id=str(getattr(r, "id")),
                record_type=str(getattr(r, "record_type")),
                title=str(getattr(r, "title")),
                subtitle=str(getattr(r, "subtitle", "")),
                expiry_or_next_date=getattr(r, "expiry_or_next_date", None),
                status=str(getattr(r, "status", "active")),
            )
            for r in raw_records[:MAX_RECORDS]
        ]

        # 5. Today's journal notes + On This Day memories from prior years
        raw_entries = list(self._journal.list_entries(status="active"))
        today_notes: list[TodayJournalItem] = []
        on_this_day: list[TodayJournalItem] = []
        for entry in raw_entries:
            entry_date = str(getattr(entry, "entry_date", ""))
            if len(entry_date) != 10:
                continue
            if entry_date == today_iso:
                today_notes.append(
                    TodayJournalItem(
                        id=str(getattr(entry, "id")),
                        title=str(getattr(entry, "title", "")),
                        snippet=_make_snippet(str(getattr(entry, "body", ""))),
                        entry_date=entry_date,
                        time_label=str(getattr(entry, "time_label", "")),
                        years_ago=0,
                        photo_id=_first_photo_id(entry),
                    )
                )
            elif entry_date[5:] == month_day and entry_date[:4] < today_iso[:4]:
                try:
                    years_ago = today.year - int(entry_date[:4])
                except ValueError:
                    years_ago = 0
                on_this_day.append(
                    TodayJournalItem(
                        id=str(getattr(entry, "id")),
                        title=str(getattr(entry, "title", "")),
                        snippet=_make_snippet(str(getattr(entry, "body", ""))),
                        entry_date=entry_date,
                        time_label=str(getattr(entry, "time_label", "")),
                        years_ago=max(1, years_ago),
                        photo_id=_first_photo_id(entry),
                    )
                )

        on_this_day.sort(key=lambda item: item.entry_date, reverse=True)
        on_this_day_trimmed = on_this_day[:MAX_ON_THIS_DAY]

        counts = TodayOverviewCounts(
            tasks_due_today=int(getattr(task_summary, "today", len(tasks_out))),
            tasks_overdue=int(getattr(task_summary, "overdue", 0)),
            habits_total=len(habits_out),
            habits_completed_today=habits_completed,
            books_reading=len(books_out),
            records_expiring_soon=len(raw_records),
            today_notes_count=len(today_notes),
            on_this_day_count=len(on_this_day),
        )

        return TodayOverviewOut(
            date=today_iso,
            counts=counts,
            tasks=tasks_out,
            habits=habits_out,
            reading_books=books_out,
            expiring_records=records_out,
            today_notes=today_notes,
            on_this_day=on_this_day_trimmed,
        )
