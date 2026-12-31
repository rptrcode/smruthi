# Reflection, Digests, Habits & Portable Exports Module Design

Design and implementation blueprint for **Expansion Phase 4** (`app/modules/exports/` plus extensions to `journal`, `habits`, `tasks`, `books`, and `frontend/`). See [Expansion Phase 4](roadmap.md#expansion-phase-4--reflection-digests-habits--focus) and [Planned Target Architecture](architecture.md#7-planned-target-architecture-expansion-phases-15).

Goal: Turn captured memories, habits, books, and tasks into calm reflection views, realistic habit analytics, and human-readable portable exports.

The committed Journal export-format backlog also includes HTML, JSON, plain text, PDF, and DOCX. Their archive/HTTP contracts will be designed in a later export slice. This document does not define a general import/export schema yet.

---

## 1. Module Structure & Boundaries

- **New Backend Module (`app/modules/exports/`):**
  - `__init__.py` — Exports `router`.
  - `interfaces.py` — Read-only `Protocol` interfaces for `journal`, `records`, `books`, `tasks`, `habits`, `trips`, and `media` (never queries other modules' SQLite tables directly).
  - `digest_builder.py` — Generates Weekly Check-In, Monthly/Yearly Life Digest, Year-in-Books, and Emergency Vault Sheet in Markdown and print-ready HTML/PDF.
  - `archive_builder.py` — Streaming ZIP generator and optional **1-way Obsidian-compatible Markdown Vault Mirror** (`Journal/YYYY/...md`, `Tasks/...md`, `Trips/...md`, `Records/...md`, `Books/...md`, `media/...`) with YAML frontmatter (`date`, `tags`, `location`, `status`) and `[[wiki-links]]`, streamed without buffering all media files in RAM. *(Strictly 1-way Smruthi → Markdown so SQLite remains the single source of truth; no two-way file-edit sync.)*
  - `router.py` — `/api/exports/*` protected by `auth.require_owner`.
- **Existing Backend Extensions:**
  - `app/modules/journal/` — Optional `mood`, `energy`, `weather_json`, and `audio_attachment_id` fields; `GET /api/journal/on-this-day` and `GET /api/journal/flashback`.
  - `app/modules/habits/` — Extend check-ins with `status` (`done` \| `skipped`) so intentional rest/sick days preserve streaks; add `GET /api/habits/analytics` (streaks, 90-day heatmap, mood correlation).
  - `app/modules/tasks/` — Add `focus_sessions` table for Pomodoro/Focus timer logs linked to a `task_id` or `book_id`.
  - `app/modules/books/` — Add `reading_goals` (yearly target count) in `settings` or `books` + `GET /api/books/year-in-review?year=YYYY`.

---

## 2. SQLite Schema Extensions (`data/smruthi_core.db`)

### `journal_entries` additions (owned by `app/modules/journal/`)
| Column | Type | Notes |
|---|---|---|
| `mood` | `TEXT NULL` | Compact pill (`calm` \| `happy` \| `energized` \| `tired` \| `stressed` \| `low`) |
| `energy` | `INTEGER NULL` | `1`–`5` scale |
| `weather_json` | `TEXT NULL` | Optional `{temp_c, condition, city}` snapshot captured at creation |
| `audio_attachment_id` | `TEXT NULL` | Links an inline voice recording (`media_attachments.id`) with playable audio + editable transcript |

### `habit_checkins` update (owned by `app/modules/habits/`)
| Column | Type | Notes |
|---|---|---|
| `status` | `TEXT NOT NULL DEFAULT 'done'` | `done` \| `skipped` (rest/sick day — excluded from streak breaks, shown distinctly on heatmap) |

### `focus_sessions` (owned by `app/modules/tasks/`)
| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT PK` | Client UUID |
| `entity_type` | `TEXT NOT NULL` | `task` \| `book` \| `free` |
| `entity_id` | `TEXT NULL` | Linked task or book UUID |
| `started_at`, `ended_at` | `TEXT NOT NULL` | UTC ISO timestamps |
| `duration_mins` | `INTEGER NOT NULL` | Completed focus duration |
| `notes` | `TEXT NOT NULL` | Optional session takeaway |

---

## 3. REST API Contract

| Method & Path | Purpose |
|---|---|
| `GET /api/journal/on-this-day?month=MM&day=DD` | Past Journal entries & photo thumbnails from prior years |
| `GET /api/journal/flashback` | Random resurfacing card (past note or random `book_notes` highlight) |
| `GET /api/habits/analytics?days=90` | Current/best streaks (respecting `skipped` days), heatmap counts, optional mood overlap |
| `POST /api/focus-sessions` / `GET /api/focus-sessions` | Log and view focus timer sessions |
| `GET /api/books/year-in-review?year=YYYY` | Finished books shelf, pages read, goal progress, top highlights |
| `GET /api/exports/weekly-checkin` | Structured weekly review payload (tasks, habits, reading, expiring records, drafts) |
| `GET /api/exports/life-digest?period=2026-12&format=md\|html` | Printable Monthly or Yearly Life Digest |
| `GET /api/exports/emergency-vault?format=md\|html` | Printable/offline Documents + Health + key People contact sheet |
| `GET /api/exports/portable-archive.zip` | Streaming ZIP of all Obsidian-compatible Markdown files (YAML frontmatter + `[[wiki-links]]`) + referenced media |
| `POST /api/exports/vault-mirror` | Trigger a local 1-way Obsidian-ready `.md` mirror under the configured desktop directory (`exports.vault_mirror_dir` in `config.yaml`) |

---

## 4. Client UX & Edge Security

- **Print-Ready PDF without Heavy Server Dependencies:** Render clean print-styled HTML (`@media print`) in the PWA so desktop/mobile browsers produce crisp PDFs with zero server-side headless Chromium overhead.
- **Project Idea Board:** Toggle between Tree/List and Stage Kanban (**Idea → Active → Paused → Done**) with `done/total` completion bars.
- **Inline Audio Player:** Journal entries with `audio_attachment_id` render a compact HTML5 `<audio>` player above the editable transcript.
- **OCI Caddy Allowlist:** Add `/api/exports/*` and `/api/focus-sessions*` to `deploy/oci/Smruthi.Caddyfile` and `tests/test_caddy_routes.py`.

---

## 5. Verification Checklist

- **API tests (`tests/test_exports_api.py`, `tests/test_habits_api.py`, `tests/test_journal_api.py`):** Habit streak calculation with `skipped` rest days, `on-this-day` date matching, focus session logging, Life Digest Markdown output, Emergency Vault filtering, and streaming ZIP archive integrity check.
- **Edge & doc tests:** `tests/test_caddy_routes.py` and `tests/test_documentation.py`.
- **Manual PWA acceptance:** See [Expansion Phase 4 exit check](roadmap.md#expansion-phase-4--reflection-digests-habits--focus).
