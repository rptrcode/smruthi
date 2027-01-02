# Overview, Quick Capture & Productivity Module Design

Design and implementation blueprint for **Expansion Phase 1** (`app/modules/overview/` plus targeted extensions to `tasks`, `journal`, `settings`, and `frontend/`). See [Expansion Phase 1](roadmap.md#expansion-phase-1--daily-command-center--frictionless-capture) and [Planned Target Architecture](architecture.md#7-planned-target-architecture-expansion-phases-15).

Goal: Make Smruthi the fastest morning briefing and capture surface across desktop and mobile without breaking module boundaries.

---

## 1. Module Structure & Boundaries

- **New Backend Module (`app/modules/overview/`):**
  - `__init__.py` — Exports `router` (no SQLite tables owned; strictly read-only aggregator).
  - `interfaces.py` — Small `Protocol` interfaces consumed from `tasks`, `habits`, `books`, `records`, and `journal` (`TodayTasksReader`, `TodayHabitsReader`, `ReadingNowReader`, `ExpiringRecordsReader`, `OnThisDayReader`).
  - `schemas.py` — `TodayOverviewResponse` Pydantic DTO.
  - `service.py` — Composes the Today payload from injected protocols; zero direct SQL queries against other modules' tables.
  - `router.py` — `GET /api/overview/today?date=YYYY-MM-DD` protected by `auth.require_owner`.
  - `dependencies.py` — Wires concrete module services to `OverviewService`.
- **Existing Backend Extensions:**
  - `app/modules/tasks/` — Add `task_templates` + `task_template_items`, `next_action_task_id` on `task_projects`, and subtask reorder endpoint.
  - `app/modules/settings/` — Persist `saved_views_json` (pinned filter chips) and `journal_templates_json` (editable starter templates).
- **Frontend (`frontend/src/features/overview/` & `frontend/src/components/`):**
  - `TodayView.tsx` — Compact mobile-first cards (Today’s Tasks, Habits Left Today, Currently Reading `+10p`, Expiring Soon, On This Day).
  - `QuickCaptureSheet.tsx` — Global `+` floating action / keyboard shortcut (`Alt+N` / `Ctrl+Shift+N`) bottom sheet supporting Note, Task, Voice Memo, Photo, or Place without switching tabs.
  - `SavedViewsStrip.tsx` — Reflowed/wrapped pinned filter chips (zero horizontal scrolling on mobile or desktop per `AGENTS.md`).

---

## 2. SQLite Schema Extensions (`data/smruthi_core.db`)

### `task_templates` & `task_template_items` (owned by `app/modules/tasks/`)
| Table / Column | Type | Notes |
|---|---|---|
| `task_templates.id` | `TEXT PK` | Client UUID |
| `task_templates.name` | `TEXT NOT NULL` | e.g., `"Weekend Roadtrip Packing"`, `"Flight Prep"` |
| `task_templates.category` | `TEXT NOT NULL` | `travel` \| `routine` \| `project` \| `custom` |
| `task_templates.default_priority` | `TEXT NOT NULL` | `P1`–`P4` |
| `task_template_items.id` | `TEXT PK` | Client UUID |
| `task_template_items.template_id` | `TEXT NOT NULL FK` | References `task_templates(id) ON DELETE CASCADE` |
| `task_template_items.title` | `TEXT NOT NULL` | Checklist item title |
| `task_template_items.sort_order` | `INTEGER NOT NULL` | Order when spawned |

### Targeted Column & YAML Preference Additions
- `task_projects.next_action_task_id` (`TEXT NULL`) — Highlights one next-action task per project in Today/All views (auto-cleared when completed or deleted).
- `config/app-settings.defaults.yaml` & `data/user-settings.yaml` (via `app/modules/settings/`):
  - `default_tab: today`
  - `saved_views` — Array of `{id, label, tab, filter}` rendered as wrapped/reflowed chips in `TodayView`.
  - `journal_templates` — Starter templates (*Morning Intention*, *Evening Gratitude*, *Trip Log*, *Meeting / Idea Dump*, *Weekly Review*).
  - `journal_reminder_enabled` / `journal_reminder_time` (default `"21:00"`) — Opt-in daily Journal writing reminder via `app/modules/push/`.

---

## 3. REST API Contract

| Method & Path | Purpose |
|---|---|
| `GET /api/overview/today?date=YYYY-MM-DD` | Aggregated Today briefing (due/overdue tasks, unchecked habits, active reading books, records expiring in 30d, On This Day notes) |
| `GET /api/task-templates` / `POST /api/task-templates` | List or create reusable checklist templates |
| `POST /api/task-templates/{id}/spawn` | Spawn a fresh Project (or Task + Subtasks) from a template in one call |
| `PUT /api/tasks/{task_id}/subtasks/reorder` | Reorder subtasks cleanly |
| `PATCH /api/task-projects/{project_id}` | Set/clear `next_action_task_id` |
| `PUT /api/settings` | Persist `saved_views_json` and `journal_templates_json` |

---

## 4. Client UX, Offline Sync & Edge Security

- **Obsidian-Style Markdown & Daily Notes:**
  - **Daily Note Flow:** 1-tap **"Open Today's Note"** (`YYYY-MM-DD`) pre-filled with the selected starter template directly from `TodayView`.
  - **Live Preview / Split Markdown Editor:** Lightweight safe Markdown rendering (bold, headings, lists, inline `- [ ]` checkboxes) with desktop Live Preview or Split-Pane view, plus 1-tap **Promote to Task** next to any `- [ ]` line and an optional **Open Note Checkboxes** rollup in `Tasks`.
  - **Hierarchical `#nested/tags` & Autocomplete:** Support slash-nested tags (e.g., `#travel/coorg`, `#health/dental`) with `#` autocomplete backed by the cached offline tag list; filtering a parent tag (`#travel`) matches all child tags (`#travel/*`).
  - **`Ctrl+K` Command Palette:** Extend Universal Search with a `>` command prefix (`> New Daily Note`, `> Add Task`, `> Spawn Packing Checklist`, `> Export Vault`).
- **Custom Snooze:** Extend task snooze actions with **Next week** (Monday 09:00 local) and **Pick date/time** updating `reminder_time` via `PATCH /api/tasks/{id}`.
- **PWA Home-Screen Shortcuts:** Configure `shortcuts` in `frontend/vite.config.ts` (`manifest.webmanifest`) for `/new-note`, `/new-record`, `/books?action=progress`, `/new-task`, and `/habits`.
- **Offline Support:** `TodayView` reads cached `GET /api/overview/today` from Dexie `apiCache` (or computes from cached module lists if offline); `QuickCaptureSheet` writes straight into the existing FIFO `syncOutbox`.
- **OCI Caddy Allowlist:** Add `/api/overview/*` and `/api/task-templates*` to `deploy/oci/Smruthi.Caddyfile` and `tests/test_caddy_routes.py`.

---

## 5. Verification Checklist

- **API tests (`tests/test_overview_api.py`, `tests/test_tasks_api.py`):** Today aggregation via protocols, template spawn idempotency, subtask reorder, `next_action_task_id` clearing on task completion, and `saved_views_json` round-trip.
- **Edge & doc tests:** `tests/test_caddy_routes.py` and `tests/test_documentation.py`.
- **Manual PWA acceptance:** See [Expansion Phase 1 exit check](roadmap.md#expansion-phase-1--daily-command-center--frictionless-capture).
