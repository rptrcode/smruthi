"""Protocol interfaces for read-only Today overview aggregation."""

from __future__ import annotations

from datetime import date
from typing import Protocol, Sequence


class TodayTasksReader(Protocol):
    """Read due/overdue tasks and summary counts for the Today overview."""

    def list_tasks(
        self,
        *,
        today: date | None = None,
        view: str | None = None,
        include_completed: bool = False,
    ) -> Sequence[object]: ...

    def get_summary(self, *, today: date | None = None) -> object: ...


class TodayHabitsReader(Protocol):
    """Read active habits and check-in state for the anchor date."""

    def list_habits(
        self,
        *,
        anchor_date: date | None = None,
        include_archived: bool = False,
    ) -> Sequence[object]: ...


class ReadingBooksReader(Protocol):
    """Read books currently on the reading shelf."""

    def list_books(self, *, status: str | None = None) -> Sequence[object]: ...


class ExpiringRecordsReader(Protocol):
    """Read records expiring or due soon."""

    def list_records(self, *, expiring_within_days: int | None = None) -> Sequence[object]: ...


class JournalOverviewReader(Protocol):
    """Read active journal entries for Today's Note and On This Day."""

    def list_entries(self, *, status: str = "active", limit: int | None = None) -> Sequence[object]: ...
