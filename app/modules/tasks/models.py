"""Domain dataclasses for the tasks module."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class TaskProject:
    id: str
    name: str
    color: str
    is_favorite: bool
    sort_order: int
    created_at: str
    task_count: int = 0
    status: str = "active"  # idea | active | paused | completed
    description: str = ""
    next_action_task_id: str | None = None


@dataclass(frozen=True)
class TaskTemplateItem:
    id: str
    template_id: str
    title: str
    sort_order: int


@dataclass(frozen=True)
class TaskTemplate:
    id: str
    name: str
    category: str
    default_priority: int
    created_at: str
    items: list[TaskTemplateItem] = field(default_factory=list)


@dataclass(frozen=True)
class TaskLabel:
    id: str
    name: str
    color: str
    is_favorite: bool
    created_at: str
    task_count: int = 0


@dataclass(frozen=True)
class Subtask:
    id: str
    task_id: str
    title: str
    is_completed: bool
    position: int


@dataclass(frozen=True)
class Task:
    id: str
    title: str
    description: str
    due_date: str | None
    reminder_time: str | None
    priority: int
    project_id: str | None
    source_entry_id: str | None
    is_completed: bool
    completed_at: str | None
    recurrence: str
    position: int
    created_at: str
    updated_at: str
    label_ids: list[str] = field(default_factory=list)
    subtasks: list[Subtask] = field(default_factory=list)


@dataclass(frozen=True)
class TaskToggleResult:
    task: Task
    recurring_advanced: bool = False
    previous_due_date: str | None = None


@dataclass(frozen=True)
class TaskSummary:
    inbox: int
    today: int
    upcoming: int
    someday: int
    overdue: int
    completed: int
