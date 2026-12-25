"""FastAPI dependency wiring for the tasks module."""

from __future__ import annotations

from fastapi import Request

from app.modules.tasks.repository import SqliteTasksRepository
from app.modules.tasks.service import TasksService


def get_tasks_service(request: Request) -> TasksService:
    repository = SqliteTasksRepository(request.app.state.database_path)
    return TasksService(repository)
