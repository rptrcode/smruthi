"""Business rules for habits and 7-day rolling check-in markers."""

from __future__ import annotations

from datetime import date, timedelta

from app.core.exceptions import NotFoundError
from app.modules.habits.models import Habit
from app.modules.habits.repository import HabitsRepository
from app.modules.habits.schemas import HabitCreate, HabitUpdate


def _seven_day_window(anchor: date) -> list[str]:
    """Return 7 ISO dates ending on anchor (previous 6 days + today)."""
    return [(anchor - timedelta(days=offset)).isoformat() for offset in range(6, -1, -1)]


class HabitsService:
    """Coordinate habit management and idempotent daily check-ins."""

    def __init__(self, repository: HabitsRepository) -> None:
        self._repository = repository

    def list_habits(
        self, *, anchor_date: date | None = None, include_archived: bool = False
    ) -> list[Habit]:
        window = _seven_day_window(anchor_date or date.today())
        return self._repository.list_habits(
            window_dates=window,
            include_archived=include_archived,
        )

    def create_habit(
        self, payload: HabitCreate, *, anchor_date: date | None = None
    ) -> Habit:
        window = _seven_day_window(anchor_date or date.today())
        if payload.id:
            existing = self._repository.get_habit(payload.id, window_dates=window)
            if existing is not None:
                return existing
        return self._repository.create_habit(
            name=payload.name,
            color=payload.color,
            window_dates=window,
            habit_id=payload.id,
        )

    def update_habit(
        self,
        habit_id: str,
        payload: HabitUpdate,
        *,
        anchor_date: date | None = None,
    ) -> Habit:
        window = _seven_day_window(anchor_date or date.today())
        updated = self._repository.update_habit(
            habit_id,
            window_dates=window,
            name=payload.name,
            color=payload.color,
            sort_order=payload.sort_order,
            is_archived=payload.is_archived,
        )
        if not updated:
            raise NotFoundError(f"Habit '{habit_id}' not found.")
        return updated

    def delete_habit(self, habit_id: str) -> None:
        if not self._repository.delete_habit(habit_id):
            raise NotFoundError(f"Habit '{habit_id}' not found.")

    def check_in(
        self,
        habit_id: str,
        *,
        check_date: str | None = None,
        anchor_date: date | None = None,
    ) -> Habit:
        today = anchor_date or date.today()
        window = _seven_day_window(today)
        target_date = check_date or today.isoformat()
        updated = self._repository.record_checkin(
            habit_id, target_date, window_dates=window
        )
        if not updated:
            raise NotFoundError(f"Habit '{habit_id}' not found.")
        return updated

    def undo_check_in(
        self,
        habit_id: str,
        check_date: str,
        *,
        anchor_date: date | None = None,
    ) -> Habit:
        window = _seven_day_window(anchor_date or date.today())
        updated = self._repository.delete_checkin(
            habit_id, check_date, window_dates=window
        )
        if not updated:
            raise NotFoundError(f"Habit '{habit_id}' not found.")
        return updated
