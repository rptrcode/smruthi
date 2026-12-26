# ಸ್ಮೃತಿ (Smruthi) Project Roadmap

**ಸ್ಮೃತಿ (Smruthi)** is a single-user personal journal, habit tracker, daily task organizer, and memory capture app, with a desktop web interface and one Android app. Both clients view and organize the same person's records. Android adds native photo capture, voice notes, device reminders, and calendar actions. The desktop hosts FastAPI, SQLite, attachments, and in-process transcription and host-run backups. OCI provides remote HTTPS access. Private OCI staging for Colab and encrypted Google Drive recovery are planned.

Finance, bank/card SMS import, bill/renewal tracking, and money management live in the sibling **ನಿಧಿ (Nidhi)** app (`nidhi-wealth`).

> **Development policy (pre-live data):** This app is still in active development—do **not** preserve backward compatibility. Prefer clean, direct refactors of SQLite schemas, FastAPI endpoints, and client models on disposable dev databases instead of writing migration shims or legacy fallbacks, until a live-data release gate is explicitly set.

## Target architecture

| Component | Responsibility |
|---|---|
| Desktop web | View and organize journal entries, item records, personal tasks, habits, and attachments. Record voice notes through the browser over HTTPS. |
| Android | Native Kotlin and Jetpack Compose for daily journaling, one-tap habit check-ins, personal tasks, native item photos, voice recording, and local reminder notifications. Uses the same FastAPI endpoints for reads and edits. |
| Local desktop | Run FastAPI and SQLite on a dedicated loopback port, load host/storage/worker config from server-side `config.yaml` (see `config.example.yaml`), store photo/audio attachments, and run background work such as local transcription and encrypted backups. The server is the source of truth for shared records and UI-configurable `/api/settings`. |
| OCI VM | Serve the public HTTPS hostname through Caddy. Forward traffic to a loopback-bound reverse SSH port opened by the desktop. Run the desktop app and tunnel as restartable services. |
| OCI Object Storage and Colab | Stage selected samples privately, give notebooks short-lived access, and bring results back as drafts for review. |
| Google Drive | Store downloadable, versioned, age-encrypted backup files in the user's Drive. Back up SQLite records and media together and support restoring them from a fresh install. |

Keep the backend a modular monolith. Build one slice at a time under `app/modules/`. Use matching modules under `static/js/modules/` when the desktop web client enters delivery. Keep routers thin and business rules in services, with repository protocols around persistence. Modules should use public contracts for cross-feature reads and actions. Add brief ADRs under `docs/adr/` for significant architectural decisions (auth, attachment storage, local transcription, Google Drive media backup, Colab staging).

- **Master feature status:** See [docs/features.md](features.md) for the committed feature backlog by area (`Done`, `In progress`, `Planned`, `Deferred`).
- **Uncommitted ideas & open questions:** See [docs/ideas.md](ideas.md) for `Not planned` concepts, follow-on candidates, and decisions to confirm during implementation.

## Delivery phases

### 0 Local FastAPI foundation and Android shell

Reuse the proven modular FastAPI + SQLite + Jetpack Compose shell architecture from `nidhi-wealth` on a dedicated loopback port and disposable SQLite database.

- Start the modular FastAPI app (`app/main.py`, `app/core/`) with `/api/health` and standard domain error mappings.
- Initialize SQLite persistence and scaffold the Android Jetpack Compose shell with the primary destinations (**Journal**, **Tasks**, **Habits** or **Tasks + Habits**, **Settings**).
- **Exit check:** Android connects to the local FastAPI instance, verifies `/api/health`, and survives app and server restarts with a clean disposable database.

### 1 Secure remote access and recovery

Replicate the proven single-owner authentication, HTTPS-only Android `remote` variant, OCI Caddy + reverse SSH tunnel, and encrypted Google Drive backup/restore pipeline.

- Add owner sign-in and route protection (`app/modules/auth/`), with Android Keystore biometric/device-lock session unlock.
- Deploy remote HTTPS on OCI (`smruthi.<domain>`) with a strict Caddy route allowlist and automated route-coverage pytest check.
- Implement host-only SQLite snapshot/restore and age-encrypted Google Drive uploads (designed from the start to extend to media attachments in Phase 4).
- **Exit check:** The phone signs in over mobile data via OCI HTTPS, survives a tunnel reconnect, and confirms a restored snapshot on an isolated instance.

### 2 Journal, notes, and item records

Start with the core memory and reflection workflow.

- Start **Journal** with a **New note** action for dated entries and raw ideas (e.g., in an `Ideas` book or tagged `#idea`).
- Add **item records** with tags and basic search across titles, bodies, and tags.
- Once Journal can save notes, prioritize **Create task from a note** as its first follow-on: create a task in Tasks with the note title, an optional project assignment, and a `source_entry_id` link back to the source note.
- **Exit check:** Create a dated note and a tagged item on Android, search for them after relaunch, and create a linked task from a note whose back-link opens the source note.

### 3 Tasks, projects, habits, and reminders

Fold Sankalpa's single-owner **Projects + Tasks + Subtasks + Labels** model into `app/modules/tasks/` (see [docs/tasks-module-plan.md](tasks-module-plan.md); no multi-user workspaces and no legacy `sankalpa.db` data migration).

- Organize tasks with **Projects** (name, color, favorite, sort order), **Labels**, **Priorities** (`P1`–`P4`), **Subtasks** (ordered implementation checklists with `done/total` progress), due dates, completion, simple recurrence (`none`, `daily`, `weekly`, `monthly`), and optional `source_entry_id` links back to Journal notes/ideas.
- Keep **Android** compact: one **Tasks** list grouped into **Today**, **Upcoming**, and **Someday**, plus a lightweight project/label filter. Each row shows a completion control (priority-tinted), title, subtask progress badge when present, and due time or reminder indicator. Use one **Add task** action and put subtasks, project, labels, description, and recurrence in the task detail sheet.
- Offer a prefilled **Add to Calendar** action first. Treat reading the device calendar and two-way calendar sync as separate opt-in features.
- Add **Habits** within the Tasks destination (or its own top-level tab) after basic tasks and reminders:
  - Show one compact row per habit with its name, a one-tap check-in for today, and seven date markers for today and the previous six days.
  - Use a checkmark for each completed day. Save check-ins through FastAPI and show the confirmed state on Android. Leave charts and home-screen widgets for a later slice.
- Store reminder preferences on the server and sync them to Android for local notification scheduling. Reconcile edits, snoozes, completions, and device restarts. Use ordinary notifications by default; evaluate exact alarms only for a workflow that requires precise timing.
- **Habits acceptance check:** Check in on Android, verify that today's marker is checked, and relaunch the app. Confirm the checkmark persists and the row still shows seven days. Repeating the same check-in must leave one saved record for that habit and date.
- **Exit check:** Create a project, a task with subtasks linked to a journal idea, and a reminder on desktop; verify task/subtask state and updated notification on Android after sync, and confirm any earlier reminder was canceled.

### 4 Item photos and voice notes

- Support photo attachments on journal notes, item records, and tasks. Capture photos natively on Android and support upload from desktop. Preserve record links across retries.
- Record **voice notes** using Android's microphone and the desktop browser over HTTPS. Save audio before processing, show transcription status, and let users edit the transcript before saving a journal entry or creating a task.
- Move transcription from FastAPI background tasks to a local desktop worker. Keep audio available after processing failures. Preserve pending captures on Android while the desktop is unavailable.
- Extend local snapshot and Google Drive backup/restore to cover photos, audio recordings, and their record links.
- **Exit check:** Capture an item photo and an offline voice note on Android. Reconnect, complete local transcription, and verify the files and links on desktop and in a test restore.

### 5 Desktop web interface and parity

Build the desktop client as a responsive web app under `static/js/modules/<feature>/` (`<feature>Api.js`, `<feature>View.js`, `<feature>Controller.js`) with `static/js/core/apiClient.js`.

- Match Android's core destinations (**Journal**, **Tasks**, **Habits**, **Settings**) with desktop-friendly layouts and narrow-viewport support.
- Deliver Journal notes, Tasks (with Sankalpa-style project sidebar, Board/List toggle, and drag-and-drop rescheduling on desktop), Habits, search, photo uploads, and HTTPS browser voice recording using the shared FastAPI contracts.
- **Exit check:** On desktop, sign in, create a note, check in to a habit, and complete a task; confirm state matches on Android and persists across refresh and relaunch.

### 5.5 Unified Records (Personal Memory Vault)

Provide one clean structured-records module (`app/modules/records/`, `static/js/modules/records/`, Android `records/`) with typed templates for **Items & Inventory**, **Documents & IDs**, **Vehicle & Home Maintenance**, **Health & Medical**, **People/Birthdays/Gifts**, and **Places & Experiences**—while keeping purchase spend in **Nidhi**.

- **Backend:** Single `records` SQLite table with shared indexed columns (`record_type`, `title`, `subtitle`, `status`, `location_or_storage`, `primary_date`, `expiry_or_next_date`, `rating`, `notes`, `tags_json`, `attributes_json`), reusing `/api/media` (`entity_type="record"`) for photos/scans and `/api/tasks` for renewal/service reminders.
- **Android presentation:** `Journal | Records | Books | Tasks | Habits` in the bottom pill bar (with Settings on the top-right `S` avatar), horizontal type filter chips, an automatic **Expiring / Due Soon** strip (within 30 days), template-based quick-add sheet, photo gallery, edit mode, and one-tap **Create Reminder Task** + **Add to Calendar**.
- **Desktop web presentation:** **Records** sidebar item with collection filters (`All Records`, `Expiring Soon`, and the 6 types with counts), type-aware status filter chips, Grid/Table toggle, photo/scan uploads, and detail/edit modal.
- **Exit check:** Create an Item record with a photo and warranty expiry date on Android, confirm it appears under Expiring Soon on desktop web, edit its storage location, and create a synced reminder task from it.

### 5.6 Book & Reading Tracker (`app/modules/books/`)

Dedicated reading tracker across FastAPI (`app/modules/books/`), Desktop Web (`static/js/modules/books/`), and Android (`books/`) for personal library shelves (`reading`, `to_read`, `finished`, `wishlist`, `paused`, `dnf`), page-progress tracking, lending tracker, quotes/highlights (`book_notes`), reading stats (`/api/books/summary`), and cover/page photos via `/api/media` (`entity_type="book"`).

### 5.7 Universal Search (`app/modules/search/`)

Cross-entity search (`GET /api/search`) returning grouped instant matches across **Journal**, **Records**, **Books**, **Book Notes**, **Tasks**, and **Habits**, surfaced via `Ctrl+K` / sidebar button on Desktop Web and a 1-tap circular search button beside Android's floating bottom pill bar.

### 5.8 Automatic Journal Location, City Tagging & Geotagged Photo Map

Upgrade Journal creation, camera/gallery photo uploads, and the Map view so locations and photos are captured and visualized automatically across Backend, Desktop Web, and Android:

- **Backend:** Auto-derive and deduplicate a lowercase city tag (e.g., `#bengaluru`) from `location.place_name` in `JournalService.create_entry`; add `GET /api/journal/reverse-geocode?lat=&lng=` (Nominatim with graceful offline fallback, added to `Smruthi.Caddyfile`); add `latitude`, `longitude`, and `location_name` columns + upload fields to `media_attachments`.
- **Android:** Add `ACCESS_COARSE_LOCATION` / `ACCESS_FINE_LOCATION` and native `LocationManager` + `Geocoder` + `ExifInterface` helper (`LocationDetector.kt`); auto-detect location & city tag in New Journal Entry (using today's real date & coordinates); geotag camera captures and gallery photos (persisting coords in `PendingCapture`); upgrade `JournalMapTab` with dynamic bounds and circular photo thumbnail pins + cluster photo strip.
- **Desktop Web:** Auto-detect browser geolocation → `/api/journal/reverse-geocode` in New Journal Entry, pre-fill location & city tag, display location badges, and pass coordinates on photo uploads.
- **Exit check:** Create a Journal entry and take a camera photo on Android; confirm the city tag is attached automatically and the real photo thumbnail appears at its GPS pin in the Android Map tab. Confirm the location matches on Desktop Web and that desktop-created entries and photo uploads persist their location metadata.

### 6 OCI samples and Colab processing

- Add an explicit **Send Sample** action. Preview the files and fields to be transferred, redact personal details where possible, and upload only the selected assets to a private bucket.
- Give the notebook short-lived read access to the selected objects. Track the sample, source record, processing status, and expiry. Apply a retention period and delete staged files when the processing window ends.
- Import outputs as drafts. Validate the output format and let the user review proposed changes such as OCR fields, suggested tags, or corrected transcripts before updating records. Keep routine transcription local because Colab runtimes can disconnect.
- **Exit check:** Send one sample, process it in Colab, review and import the result, and verify access expires.

## References

- [Android alarm scheduling](https://developer.android.com/develop/background-work/services/alarms/schedule) and [Calendar Provider](https://developer.android.com/identity/providers/calendar-provider)
- [Browser microphone access (`getUserMedia`)](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
- [SQLite backup API](https://www.sqlite.org/backup.html) and [Google Drive authorization scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)
- [Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https) and [OpenSSH remote forwarding](https://man.openbsd.org/ssh#R)
- [OCI Object Storage security](https://docs.oracle.com/en-us/iaas/Content/Security/Reference/objectstorage_security.htm) and [Colab runtime limits](https://research.google.com/colaboratory/faq.html)
