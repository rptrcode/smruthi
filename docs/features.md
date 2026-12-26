# ಸ್ಮೃತಿ (Smruthi) Feature Catalog

Master status table of all **committed** feature slices for **ಸ್ಮೃತಿ (Smruthi)** across the backend, Android, and desktop web clients.

- Delivery phases and acceptance checks live in the [Project Roadmap](roadmap.md).
- Uncommitted / `Not planned` concepts and open design questions live in [Ideas & Parking Lot](ideas.md).

## Status definitions

- **Done:** Stated scope is implemented and verified.
- **In progress:** Implementation exists or is underway; remaining verification or follow-up steps are noted.
- **Planned:** Committed in scope; scheduled in the [roadmap](roadmap.md).
- **Deferred:** Paused until a prerequisite or pre-live-data gate is revisited.

Difficulty reflects implementation effort across FastAPI and Android. Dependency order in [roadmap.md](roadmap.md) takes precedence when selecting the next slice.

## Committed feature backlog

| Feature area | Difficulty | Priority | Status | Feature slice | Current scope, status notes, or dependency |
|---|---|---|---|---|---|
| Platform and owner access | Easy | Foundation | Done | Local FastAPI baseline & SQLite foundation | Modular FastAPI core, `/api/health`, domain error mapping, and disposable SQLite setup on port `9170`. |
| Platform and owner access | Easy | Foundation | Done | Android app shell | Kotlin + Jetpack Compose shell with Journal, Tasks, Habits, and Settings destinations plus health check. |
| Platform and owner access | Easy | Foundation | Done | Two-tier configuration (Server YAML + UI App Settings) | Server-side `config.yaml` (`config.example.yaml`, `app/core/config.py`) with env overrides, plus SQLite-backed `/api/settings` and Android Settings UI controls. |
| Platform and owner access | Hard | Release gate | Done | Authentication and OCI remote HTTPS | Single-owner sign-in, Keystore session unlock, OCI Caddy allowlist (`smruthi.siritech.cc`), hardened `smruthi-tunnel` SSH user, and desktop systemd services. |
| Journal and media | Medium | Core | Done | Diary notes and journal books | Dated notes, books, tags, search, editing and deleting entries (backend, Android, desktop web), and Android List/Calendar/Media/Map tabs. Structured item records graduated to Unified Records. |
| Journal and media | Easy | Core | Done | Create task from a note | Implemented in Android & Desktop Journal Entry Detail → `POST /api/tasks` with `source_entry_id`, plus "Open source Journal note" back-link in Task Detail. |
| Journal and media | Hard | Core | Done | Item and note photo attachments | `POST /api/media/upload`, UUID disk storage under `data/media/`, `client_ref` retry deduplication, Android Camera/Gallery picker, offline pending queue, and Desktop Web upload. |
| Journal and media | Medium | Core | Planned | Auto-location, city tagging & geotagged photo map | Auto-detect location & city tag (`#city`) on new Journal entries (Android `LocationManager`/`Geocoder` + Desktop Web `geolocation` + `/api/journal/reverse-geocode`), geotag camera/gallery photos (`latitude`, `longitude`, `location_name` on `/api/media`), and render real photo thumbnail pins & cluster galleries in Android Map view (Phase 5.8). |
| Journal and media | Hard | Core | In progress | Voice notes and local transcription | Done: `/api/voice-notes` save-before-transcribe, pluggable local transcriber (`stub` / `faster-whisper`), failure retention + retry, transcript edit, promote to Journal/Task, Android `MediaRecorder` UI, and Desktop Web HTTPS voice UI. Uploads schedule transcription with FastAPI background tasks in the API process. Remaining: Kannada/English `faster-whisper` benchmark and a separate local worker. |
| Records and vault | Medium | Core | Done | Unified Records (Personal Memory Vault) | Single `app/modules/records/` engine with typed templates (**Items**, **Documents**, **Maintenance**, **Health**, **People**, **Places**), reusing `/api/media` (`entity_type="record"`) photos/scans and `/api/tasks` reminders. Phone: `Records` tab + type filter chips + expiring-soon banner + template quick-add/edit. Desktop Web: `Records` sidebar view + collection filters + Grid/Table toggle. |
| Books and reading | Medium | Core | Done | Book & reading tracker (`app/modules/books/`) | Dedicated `books` + `book_notes` module with reading shelves (`reading`, `to_read`, `finished`, `wishlist`, `paused`, `dnf`), page progress tracking, auto-dates, lending tracker, quotes/highlights notes, reading stats summary, cover/page photos via `/api/media` (`entity_type="book"`), and full Desktop Web + Android Compose UIs. |
| Cross-app UX | Medium | Core | Done | Universal Search (`Ctrl+K` / unified mobile search) | `GET /api/search` (`app/modules/search/`) searching across Journal, Records, Books, Book Notes, Tasks, and Habits with grouped instant results, type filters, Desktop Web `Ctrl+K` modal with keyboard navigation, and 1-tap Android Universal Search bottom sheet jumping straight to items. |
| Tasks and routines | Medium | Core | In progress | Projects, tasks, subtasks, and labels | Done: `app/modules/tasks/` (projects with `idea`/`active`/`paused`/`completed` stages + description, bulk `POST /api/task-projects/outline` capture for project ideas with multiple tasks & subtasks, tasks, subtasks, labels, priorities, recurrence, `source_entry_id`, `reminder_time`), Android & Desktop Web unified **All** Tasks view with a collapsible project → task → subtask tree, and **+ Idea / Project** outline sheet, plus Desktop Board/List drag-and-drop. Remaining: label chips/filter UI. See [tasks-module-plan.md](tasks-module-plan.md). |
| Tasks and routines | Medium | Core | Done | Habits under Tasks | Backend `app/modules/habits/` idempotent 7-day check-ins + Android Habits tab + Desktop Web Habits view. |
| Tasks and routines | Easy | Good to have | Done | Add task reminders to Calendar | Prefilled `CalendarContract` intent handoff from saved tasks in Android Task Detail. |
| Tasks and routines | Hard | Core | Done | Android notifications and reminder sync | Per-task `reminder_time` + `/api/settings` reminder preferences synced to Android `AlarmManager`, with snooze actions (1h / Tomorrow) and `BOOT_COMPLETED` rescheduling. |
| Desktop web | Medium | Core | Done | Desktop web interface and parity | Responsive web client under `static/js/modules/` configured for `https://smruthi.siritech.cc` covering Journal, Tasks (project sidebar, Board/List view, drag-and-drop), Habits, Voice Notes, Settings, photo uploads, and reminder preferences. |
| Backup and recovery | Medium | Core | Done | Local backup and restore | Versioned SQLite + `data/media/` `.tar.gz` / `.tar.gz.age` snapshot and isolated restore verification (`app/modules/backups/`). |
| Backup and recovery | Hard | Recovery | Planned | Google Drive encrypted backup and restore | Age-encrypted Drive uploads covering records and media attachments, with desktop-loss recovery proof. |
| Backup and recovery | Medium | Good to have | In progress | Sync and backup status | Done: Android offline-first SQLite cache (`entity_cache`), FIFO `sync_outbox`, idempotent client UUIDs across Journal/Records/Books/Tasks/Habits/Settings, offline Universal Search, `ConnectivityManager` + `WorkManager` auto-sync, and live pending sync status pill/Settings card. Web Settings shows local snapshot count and latest filename from `GET /api/backups/status`, which derives its latest timestamp from the archive file’s modification time. Remaining: surface when a restore was last successfully verified. |
| OCI samples and Colab | Hard | Later | Planned | OCI sample staging and Colab | Stage selected samples temporarily with redaction and return notebook results as reviewable drafts. |
