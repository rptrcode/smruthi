"""Tasks feature module public exports."""

from app.modules.tasks.repository import initialize_schema
from app.modules.tasks.router import router
from app.modules.tasks.schemas import TaskCreate
from app.modules.tasks.service import TasksService
from app.modules.tasks.dependencies import get_tasks_service

__all__ = ["initialize_schema", "router", "TaskCreate", "TasksService", "get_tasks_service"]
