"""Domain dataclasses for the habits module."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class HabitDayStatus:
    date: str  # YYYY-MM-DD
    completed: bool


@dataclass(frozen=True)
class Habit:
    id: str
    name: str
    color: str
    sort_order: int
    is_archived: bool
    created_at: str
    days: list[HabitDayStatus] = field(default_factory=list)
    checked_today: bool = False
