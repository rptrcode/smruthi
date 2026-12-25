"""Thin FastAPI router for habits and 7-day daily check-ins."""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, Query, Response, status

from app.modules.habits.dependencies import get_habits_service
from app.modules.habits.models import Habit
from app.modules.habits.schemas import (
    HabitCheckInRequest,
    HabitCreate,
    HabitDayStatusOut,
    HabitOut,
    HabitUpdate,
)
from app.modules.habits.service import HabitsService

router = APIRouter(prefix="/api/habits", tags=["habits"])


def _serialize_habit(habit: Habit) -> HabitOut:
    return HabitOut(
        id=habit.id,
        name=habit.name,
        color=habit.color,
        sort_order=habit.sort_order,
        is_archived=habit.is_archived,
        created_at=habit.created_at,
        checked_today=habit.checked_today,
        days=[HabitDayStatusOut(date=d.date, completed=d.completed) for d in habit.days],
    )


@router.get("", response_model=list[HabitOut])
def list_habits(
    include_archived: bool = Query(default=False),
    as_of: date | None = Query(default=None),
    service: HabitsService = Depends(get_habits_service),
) -> list[HabitOut]:
    habits = service.list_habits(anchor_date=as_of, include_archived=include_archived)
    return [_serialize_habit(h) for h in habits]


@router.post("", response_model=HabitOut, status_code=status.HTTP_201_CREATED)
def create_habit(
    payload: HabitCreate,
    service: HabitsService = Depends(get_habits_service),
) -> HabitOut:
    return _serialize_habit(service.create_habit(payload))


@router.put("/{habit_id}", response_model=HabitOut)
def update_habit(
    habit_id: str,
    payload: HabitUpdate,
    service: HabitsService = Depends(get_habits_service),
) -> HabitOut:
    return _serialize_habit(service.update_habit(habit_id, payload))


@router.delete("/{habit_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_habit(
    habit_id: str,
    service: HabitsService = Depends(get_habits_service),
) -> Response:
    service.delete_habit(habit_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{habit_id}/checkins", response_model=HabitOut)
def record_checkin(
    habit_id: str,
    payload: HabitCheckInRequest | None = None,
    service: HabitsService = Depends(get_habits_service),
) -> HabitOut:
    check_date = payload.check_date if payload else None
    return _serialize_habit(service.check_in(habit_id, check_date=check_date))


@router.delete("/{habit_id}/checkins/{check_date}", response_model=HabitOut)
def delete_checkin(
    habit_id: str,
    check_date: date,
    service: HabitsService = Depends(get_habits_service),
) -> HabitOut:
    return _serialize_habit(service.undo_check_in(habit_id, check_date.isoformat()))
