"""Pydantic HTTP request and response schemas for the tasks API."""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, field_validator

RecurrenceType = Literal["none", "daily", "weekly", "monthly"]
TaskViewType = Literal["all", "inbox", "today", "upcoming", "someday", "overdue", "completed"]
ProjectStatusType = Literal["idea", "active", "paused", "completed"]


def _validate_iso_date(value: str | None) -> str | None:
    if value is None or value == "":
        return None
    parts = value.split("-")
    if len(parts) != 3 or not all(p.isdigit() for p in parts):
        raise ValueError("due_date must be in YYYY-MM-DD format")
    year, month, day = int(parts[0]), int(parts[1]), int(parts[2])
    date(year, month, day)
    return f"{year:04d}-{month:02d}-{day:02d}"


def _validate_reminder_time(value: str | None) -> str | None:
    if value is None or value == "":
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    parts = cleaned.split(":")
    if len(parts) != 2 or not all(p.isdigit() for p in parts):
        raise ValueError("reminder_time must be in HH:MM format")
    hour, minute = int(parts[0]), int(parts[1])
    if not (0 <= hour <= 23 and 0 <= minute <= 59):
        raise ValueError("reminder_time must be a valid 24-hour time (00:00–23:59)")
    return f"{hour:02d}:{minute:02d}"


def _clean_non_empty(value: str, field_name: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"{field_name} cannot be empty")
    return cleaned


class TaskProjectCreate(BaseModel):
    id: str | None = Field(default=None, min_length=1, max_length=64)
    name: str = Field(..., min_length=1, max_length=80)
    color: str = Field(default="#38bdf8", max_length=20)
    is_favorite: bool = False
    status: ProjectStatusType = "active"
    description: str = Field(default="", max_length=2000)

    @field_validator("name")
    @classmethod
    def check_name(cls, v: str) -> str:
        return _clean_non_empty(v, "Project name")


class TaskProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    color: str | None = Field(default=None, max_length=20)
    is_favorite: bool | None = None
    sort_order: int | None = None
    status: ProjectStatusType | None = None
    description: str | None = Field(default=None, max_length=2000)
    next_action_task_id: str | None = Field(default=None, min_length=1, max_length=64)
    clear_next_action: bool = False

    @field_validator("name")
    @classmethod
    def check_name(cls, v: str | None) -> str | None:
        return None if v is None else _clean_non_empty(v, "Project name")


class TaskProjectOut(BaseModel):
    id: str
    name: str
    color: str
    is_favorite: bool
    sort_order: int
    status: ProjectStatusType = "active"
    description: str = ""
    next_action_task_id: str | None = None
    task_count: int = 0
    created_at: str


class OutlineTaskInput(BaseModel):
    id: str | None = Field(default=None, min_length=1, max_length=64)
    title: str = Field(..., min_length=1, max_length=300)
    description: str = Field(default="", max_length=4000)
    due_date: str | None = None
    priority: int = Field(default=4, ge=1, le=4)
    subtasks: list[str] = Field(default_factory=list)

    @field_validator("title")
    @classmethod
    def check_title(cls, v: str) -> str:
        return _clean_non_empty(v, "Task title")

    @field_validator("due_date")
    @classmethod
    def check_due_date(cls, v: str | None) -> str | None:
        return _validate_iso_date(v)


class ProjectOutlineCreate(BaseModel):
    id: str | None = Field(default=None, min_length=1, max_length=64)
    name: str = Field(..., min_length=1, max_length=80)
    color: str = Field(default="#38bdf8", max_length=20)
    status: ProjectStatusType = "idea"
    description: str = Field(default="", max_length=2000)
    tasks: list[OutlineTaskInput] = Field(default_factory=list)

    @field_validator("name")
    @classmethod
    def check_name(cls, v: str) -> str:
        return _clean_non_empty(v, "Project name")


class TaskLabelCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=50)
    color: str = Field(default="#c084fc", max_length=20)
    is_favorite: bool = False

    @field_validator("name")
    @classmethod
    def check_name(cls, v: str) -> str:
        return _clean_non_empty(v, "Label name")


class TaskLabelUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=50)
    color: str | None = Field(default=None, max_length=20)
    is_favorite: bool | None = None

    @field_validator("name")
    @classmethod
    def check_name(cls, v: str | None) -> str | None:
        return None if v is None else _clean_non_empty(v, "Label name")


class TaskLabelOut(BaseModel):
    id: str
    name: str
    color: str
    is_favorite: bool
    task_count: int = 0
    created_at: str


class SubtaskCreate(BaseModel):
    id: str | None = Field(default=None, min_length=1, max_length=64)
    title: str = Field(..., min_length=1, max_length=200)

    @field_validator("title")
    @classmethod
    def check_title(cls, v: str) -> str:
        return _clean_non_empty(v, "Subtask title")


class SubtaskReorderRequest(BaseModel):
    subtask_ids: list[str] = Field(default_factory=list)


class TaskTemplateCreate(BaseModel):
    id: str | None = Field(default=None, min_length=1, max_length=64)
    name: str = Field(..., min_length=1, max_length=120)
    category: Literal["travel", "routine", "project", "custom"] = "custom"
    default_priority: int = Field(default=4, ge=1, le=4)
    items: list[str] = Field(default_factory=list)

    @field_validator("name")
    @classmethod
    def check_name(cls, v: str) -> str:
        return _clean_non_empty(v, "Template name")


class TaskTemplateItemOut(BaseModel):
    id: str
    template_id: str
    title: str
    sort_order: int


class TaskTemplateOut(BaseModel):
    id: str
    name: str
    category: str
    default_priority: int
    created_at: str
    items: list[TaskTemplateItemOut] = Field(default_factory=list)


class TaskTemplateSpawnRequest(BaseModel):
    title: str | None = Field(default=None, max_length=300)
    due_date: str | None = None
    project_id: str | None = None
    priority: int | None = Field(default=None, ge=1, le=4)

    @field_validator("due_date")
    @classmethod
    def check_due_date(cls, v: str | None) -> str | None:
        return _validate_iso_date(v)


class SubtaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    is_completed: bool | None = None
    position: int | None = None

    @field_validator("title")
    @classmethod
    def check_title(cls, v: str | None) -> str | None:
        return None if v is None else _clean_non_empty(v, "Subtask title")


class SubtaskOut(BaseModel):
    id: str
    task_id: str
    title: str
    is_completed: bool
    position: int


class TaskCreate(BaseModel):
    id: str | None = Field(default=None, min_length=1, max_length=64)
    title: str = Field(..., min_length=1, max_length=300)
    description: str = Field(default="", max_length=4000)
    due_date: str | None = None
    reminder_time: str | None = None
    priority: int = Field(default=4, ge=1, le=4)
    project_id: str | None = None
    source_entry_id: str | None = None
    label_ids: list[str] = Field(default_factory=list)
    recurrence: RecurrenceType = "none"
    subtasks: list[str] = Field(default_factory=list)

    @field_validator("title")
    @classmethod
    def check_title(cls, v: str) -> str:
        return _clean_non_empty(v, "Task title")

    @field_validator("due_date")
    @classmethod
    def check_due_date(cls, v: str | None) -> str | None:
        return _validate_iso_date(v)

    @field_validator("reminder_time")
    @classmethod
    def check_reminder_time(cls, v: str | None) -> str | None:
        return _validate_reminder_time(v)


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=300)
    description: str | None = Field(default=None, max_length=4000)
    due_date: str | None = None
    clear_due_date: bool = False
    reminder_time: str | None = None
    clear_reminder_time: bool = False
    priority: int | None = Field(default=None, ge=1, le=4)
    project_id: str | None = None
    clear_project: bool = False
    source_entry_id: str | None = None
    clear_source_entry: bool = False
    label_ids: list[str] | None = None
    is_completed: bool | None = None
    recurrence: RecurrenceType | None = None
    position: int | None = None

    @field_validator("title")
    @classmethod
    def check_title(cls, v: str | None) -> str | None:
        return None if v is None else _clean_non_empty(v, "Task title")

    @field_validator("due_date")
    @classmethod
    def check_due_date(cls, v: str | None) -> str | None:
        return _validate_iso_date(v)

    @field_validator("reminder_time")
    @classmethod
    def check_reminder_time(cls, v: str | None) -> str | None:
        return _validate_reminder_time(v)


class TaskMove(BaseModel):
    due_date: str | None = None
    clear_due_date: bool = False
    position: int | None = None
    project_id: str | None = None
    clear_project: bool = False

    @field_validator("due_date")
    @classmethod
    def check_due_date(cls, v: str | None) -> str | None:
        return _validate_iso_date(v)


class TaskToggleRequest(BaseModel):
    force_complete: bool = False


class TaskOut(BaseModel):
    id: str
    title: str
    description: str
    due_date: str | None
    reminder_time: str | None = None
    priority: int
    project_id: str | None
    source_entry_id: str | None
    is_completed: bool
    completed_at: str | None
    recurrence: RecurrenceType
    position: int
    created_at: str
    updated_at: str
    label_ids: list[str] = Field(default_factory=list)
    subtasks: list[SubtaskOut] = Field(default_factory=list)


class TaskToggleOut(BaseModel):
    task: TaskOut
    recurring_advanced: bool = False
    previous_due_date: str | None = None


class TaskSummaryOut(BaseModel):
    inbox: int
    today: int
    upcoming: int
    someday: int
    overdue: int
    completed: int


class ProjectOutlineOut(BaseModel):
    project: TaskProjectOut
    tasks: list[TaskOut] = Field(default_factory=list)
