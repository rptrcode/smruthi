"""Business rules for habits and daily check-in windows (weekly, monthly, quarterly, yearly)."""

from __future__ import annotations

from datetime import date, timedelta

from app.core.exceptions import NotFoundError
from app.modules.habits.models import Habit
from app.modules.habits.repository import HabitsRepository
from app.modules.habits.schemas import HabitCreate, HabitUpdate

MAX_WINDOW_DAYS = 400


def _seven_day_window(anchor: date) -> list[str]:
    """Return 7 ISO dates ending on anchor (previous 6 days + today)."""
    return [(anchor - timedelta(days=offset)).isoformat() for offset in range(6, -1, -1)]


def _resolve_window(
    *,
    anchor_date: date | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
) -> tuple[list[str], str]:
    """Build an inclusive ISO date window and resolve today's ISO date."""
    today = anchor_date or date.today()
    today_iso = today.isoformat()
    if start_date is None and end_date is None:
        return _seven_day_window(today), today_iso
    if start_date is None or end_date is None:
        raise ValueError("Both start_date and end_date must be provided together.")
    if start_date > end_date:
        raise ValueError("start_date must be on or before end_date.")
    span_days = (end_date - start_date).days + 1
    if span_days > MAX_WINDOW_DAYS:
        raise ValueError(f"Date range cannot exceed {MAX_WINDOW_DAYS} days.")
    window = [(start_date + timedelta(days=offset)).isoformat() for offset in range(span_days)]
    return window, today_iso


class HabitsService:
    """Coordinate habit management and idempotent daily check-ins."""

    def __init__(self, repository: HabitsRepository) -> None:
        self._repository = repository

    def list_habits(
        self,
        *,
        anchor_date: date | None = None,
        start_date: date | None = None,
        end_date: date | None = None,
        include_archived: bool = False,
    ) -> list[Habit]:
        window, today_iso = _resolve_window(
            anchor_date=anchor_date, start_date=start_date, end_date=end_date
        )
        return self._repository.list_habits(
            window_dates=window,
            today_iso=today_iso,
            include_archived=include_archived,
        )

    def create_habit(
        self,
        payload: HabitCreate,
        *,
        anchor_date: date | None = None,
        start_date: date | None = None,
        end_date: date | None = None,
    ) -> Habit:
        window, today_iso = _resolve_window(
            anchor_date=anchor_date, start_date=start_date, end_date=end_date
        )
        if payload.id:
            existing = self._repository.get_habit(
                payload.id, window_dates=window, today_iso=today_iso
            )
            if existing is not None:
                return existing
        return self._repository.create_habit(
            name=payload.name,
            color=payload.color,
            window_dates=window,
            today_iso=today_iso,
            habit_id=payload.id,
        )

    def update_habit(
        self,
        habit_id: str,
        payload: HabitUpdate,
        *,
        anchor_date: date | None = None,
        start_date: date | None = None,
        end_date: date | None = None,
    ) -> Habit:
        window, today_iso = _resolve_window(
            anchor_date=anchor_date, start_date=start_date, end_date=end_date
        )
        updated = self._repository.update_habit(
            habit_id,
            window_dates=window,
            today_iso=today_iso,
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
        start_date: date | None = None,
        end_date: date | None = None,
    ) -> Habit:
        window, today_iso = _resolve_window(
            anchor_date=anchor_date, start_date=start_date, end_date=end_date
        )
        target_date = check_date or today_iso
        updated = self._repository.record_checkin(
            habit_id, target_date, window_dates=window, today_iso=today_iso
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
        start_date: date | None = None,
        end_date: date | None = None,
    ) -> Habit:
        window, today_iso = _resolve_window(
            anchor_date=anchor_date, start_date=start_date, end_date=end_date
        )
        updated = self._repository.delete_checkin(
            habit_id, check_date, window_dates=window, today_iso=today_iso
        )
        if not updated:
            raise NotFoundError(f"Habit '{habit_id}' not found.")
        return updated
