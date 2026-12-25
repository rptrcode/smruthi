"""FastAPI dependency wiring for the habits module."""

from __future__ import annotations

from fastapi import Request

from app.modules.habits.repository import SqliteHabitsRepository
from app.modules.habits.service import HabitsService


def get_habits_service(request: Request) -> HabitsService:
    repository = SqliteHabitsRepository(request.app.state.database_path)
    return HabitsService(repository)
