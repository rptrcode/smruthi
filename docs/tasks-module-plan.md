# Tasks module design

Smruthi adapts Sankalpa’s Projects + Tasks + Subtasks + Labels model for a single owner. Project descriptions and stages support idea capture, and an outline can create a project with its initial tasks and subtasks together. The pre-live policy and the decision to leave existing Sankalpa databases untouched are described in [AGENTS.md](../AGENTS.md) and [Phase 3](roadmap.md#3-tasks-projects-habits-and-reminders).

## Journal integration

Capture rough thoughts, voice notes, and photos in Journal. Creating a task from a note sets its `source_entry_id`, which the task detail uses to open the source note. Consumers can filter tasks by that ID to look up linked work. Moving a source note to Trash preserves the task and its link. The linked note opens again after it is restored.

## Client presentation

Both clients offer a collapsible project → task → subtask tree and project outline capture. Android also offers a flat task list and task details in a sheet. Desktop adds a Board/List workspace with drag-and-drop rescheduling. The [feature catalog](features.md) tracks remaining label UI work.

## Implementation and verification

- [Repository](../app/modules/tasks/repository.py) owns SQLite schema and persistence.
- [Routes](../app/modules/tasks/router.py) and [schemas](../app/modules/tasks/schemas.py) define the task, project, label, and subtask API exposed in [local OpenAPI](http://127.0.0.1:9170/openapi.json).
- [Service](../app/modules/tasks/service.py) owns task business rules, including recurring completion.
- [API tests](../tests/test_tasks_api.py) cover project and label CRUD, task and subtask workflows, recurrence, reminders, project outlines, and the Journal link lifecycle. The [roadmap](roadmap.md#3-tasks-projects-habits-and-reminders) owns cross-client acceptance.
