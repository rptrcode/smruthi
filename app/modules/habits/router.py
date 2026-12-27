"""Thin FastAPI router for habits and daily check-ins across flexible date ranges."""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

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
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    service: HabitsService = Depends(get_habits_service),
) -> list[HabitOut]:
    try:
        habits = service.list_habits(
            anchor_date=as_of,
            start_date=start_date,
            end_date=end_date,
            include_archived=include_archived,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)) from exc
    return [_serialize_habit(h) for h in habits]


@router.post("", response_model=HabitOut, status_code=status.HTTP_201_CREATED)
def create_habit(
    payload: HabitCreate,
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    service: HabitsService = Depends(get_habits_service),
) -> HabitOut:
    try:
        habit = service.create_habit(payload, start_date=start_date, end_date=end_date)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)) from exc
    return _serialize_habit(habit)


@router.put("/{habit_id}", response_model=HabitOut)
def update_habit(
    habit_id: str,
    payload: HabitUpdate,
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    service: HabitsService = Depends(get_habits_service),
) -> HabitOut:
    try:
        habit = service.update_habit(
            habit_id, payload, start_date=start_date, end_date=end_date
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)) from exc
    return _serialize_habit(habit)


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
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    service: HabitsService = Depends(get_habits_service),
) -> HabitOut:
    check_date = payload.check_date if payload else None
    try:
        habit = service.check_in(
            habit_id,
            check_date=check_date,
            start_date=start_date,
            end_date=end_date,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)) from exc
    return _serialize_habit(habit)


@router.delete("/{habit_id}/checkins/{check_date}", response_model=HabitOut)
def delete_checkin(
    habit_id: str,
    check_date: date,
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    service: HabitsService = Depends(get_habits_service),
) -> HabitOut:
    try:
        habit = service.undo_check_in(
            habit_id,
            check_date.isoformat(),
            start_date=start_date,
            end_date=end_date,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)) from exc
    return _serialize_habit(habit)
