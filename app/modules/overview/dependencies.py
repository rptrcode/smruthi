"""FastAPI dependency wiring for the Today overview module."""

from __future__ import annotations

from typing import Annotated

from fastapi import Depends

from app.modules.books import BooksService, get_books_service
from app.modules.habits import HabitsService, get_habits_service
from app.modules.journal import JournalService, get_journal_service
from app.modules.overview.service import OverviewService
from app.modules.records import RecordsService, get_records_service
from app.modules.tasks import TasksService, get_tasks_service


def get_overview_service(
    tasks: Annotated[TasksService, Depends(get_tasks_service)],
    habits: Annotated[HabitsService, Depends(get_habits_service)],
    books: Annotated[BooksService, Depends(get_books_service)],
    records: Annotated[RecordsService, Depends(get_records_service)],
    journal: Annotated[JournalService, Depends(get_journal_service)],
) -> OverviewService:
    """Compose OverviewService from public module services."""
    return OverviewService(
        tasks=tasks,
        habits=habits,
        books=books,
        records=records,
        journal=journal,
    )
