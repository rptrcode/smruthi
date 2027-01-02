"""Habits feature module public exports."""

from app.modules.habits.dependencies import get_habits_service
from app.modules.habits.repository import initialize_schema
from app.modules.habits.router import router
from app.modules.habits.service import HabitsService

__all__ = ["initialize_schema", "router", "HabitsService", "get_habits_service"]
