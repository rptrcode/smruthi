# ಸ್ಮೃತಿ (Smruthi) Project Roadmap

**ಸ್ಮೃತಿ (Smruthi)** is a single-user personal journal, habit tracker, daily task organizer, and memory capture app. It is transitioning from a dual Android + Desktop Web setup to a single full-fledged **Progressive Web App (PWA)** serving both desktop and mobile from the same codebase (see [ADR 004](adr/004-pwa-primary-client.md)). The existing `android/` app remains frozen and untouched as a fallback until the PWA passes on-phone acceptance. The desktop hosts FastAPI, SQLite, attachments, in-process transcription, Web Push reminder dispatch, and host-run backups. OCI provides remote HTTPS access. Private OCI staging for Colab and encrypted Google Drive recovery are planned.

Finance, bank/card SMS import, bill/renewal tracking, and money management live in the sibling **ನಿಧಿ (Nidhi)** app (`nidhi-wealth`).

> **Development policy (pre-live data):** This app is still in active development—do **not** preserve backward compatibility. Prefer clean, direct refactors of SQLite schemas, FastAPI endpoints, and client models on disposable dev databases instead of writing migration shims or legacy fallbacks, until a live-data release gate is explicitly set.

## Target architecture

| Component | Responsibility |
|---|---|
| Web PWA (Desktop & Mobile) | Primary installable client under `static/` for journaling, unified records, books, personal tasks, habits, photo/camera uploads, HTTPS voice recording, offline `IndexedDB` cache/sync, Web Push reminders, `.ics` calendar export, and Android Share Target capture. |
| Android (legacy, frozen) | Existing Kotlin and Jetpack Compose client retained untouched during Phase 5.9 until PWA phone cutover acceptance passes, then retired. |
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

#### Manual acceptance for Journal Trash

Trash keeps entries until they are restored. There is no automatic purge or permanent-delete action.

1. On Android, create an entry with a photo and let it sync. Move it to Trash. Confirm it disappears from Android’s List, Calendar, and Universal Search.
2. Refresh Desktop Web and open **Journal → Trash**. Confirm the entry appears there. Restore it and check its original journal, date, tags, and photo in the entry detail. Confirm its calendar thumbnail returns.
3. Move the entry to Trash from web. Sync Android and restore it from **Journal → Trash**. Refresh web and verify that it opens with the same attachment. If a task links to the entry, confirm the link opens the restored entry.
4. On Android, try moving an entry to Trash and restoring it while offline. Reconnect and sync, then confirm desktop shows the final state and the original photo.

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
- Add a desktop Journal Calendar for browsing entries by date, with uploaded photo thumbnails on day tiles, including today. Use the same saved dates and attachments as Android.
- **Exit check:** On desktop, sign in, create a note, check in to a habit, and complete a task. Confirm state matches on Android and persists across refresh and relaunch. Create a dated entry with a photo on Android, then confirm both calendars show the entry and thumbnail on the same date.

#### Manual acceptance for Journal Calendar parity

1. On Android, create a Journal entry dated today, attach a photo, and let it sync. Open **Journal → Calendar** and confirm today’s tile shows the photo.
2. Refresh Desktop Web and open **Journal → Calendar** with the same journal selected. Confirm it opens on the current month and today’s highlighted tile shows the photo. Click the tile and confirm the entry opens with its attachment.
3. Confirm a date with multiple entries opens a chooser and each entry opens from it. Use the month arrows to check an older dated entry with a photo, then use **Today** to return to the current month.
4. Check that the selected journal and search filter apply to the Calendar, and use **List** to return to the same filtered entries.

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

Journal delivery checkpoint — implementation and automated verification completed for the integrated Journal slice on 2026-12-27. It includes calendar/media attachment fixes, photo orientation, date/time selection, OSM maps on both clients, photo GPS recovery, manual city selection on both clients, and cached previews. Android tile placement uses density-scaled map coordinates, zoom follows the pinch continuously, cached tiles stay visible while new zoom levels load, and gesture tile requests are debounced. The checkpoint also includes the existing recoverable Trash groundwork required by the integrated Journal contracts. Android remote build and unit tests pass. Phase 5.8 remains in progress until the manual checks below are complete.

Manual city selection is implemented in both Journal Edit forms. Search explicitly, choose a city result, and Save Changes to persist its name and coordinates. Clear location removes the saved coordinates. Web Map and Calendar use cached JPEG thumbnails instead of full originals, and Android uses the same preview endpoint. See [the city search and preview ADR](adr/003-city-search-and-media-previews.md).

Manual acceptance remains pending. On each client, edit an entry without GPS, search for a city, select the intended region, save, reopen, and confirm the same location on the other client after sync. Check that the web map marker and attached photo thumbnail move to the selected city. Verify Cancel preserves the saved location, entering text without selecting retains the old location, and Clear location removes the map marker after saving. Check empty/error search results and retry. Confirm browser network requests for map/calendar photos use the thumbnail endpoint and that originals still open from entry details. Android search requires connectivity, while a selected location follows its existing offline edit queue.

New journal entry date/time selection is implemented on both clients. Web uses native date/time inputs and Android uses native picker dialogs. Defaults reflect the local date/time when the composer opens. Saved values use the existing entry date and time label fields, with minute precision and no timezone conversion.

Manual date/time acceptance is pending. On each client, choose a past date and a distinctive time, save and reopen the entry, and confirm both values on the other client after sync. Verify the entry appears on the chosen calendar date. Repeat with the default values and confirm changing only the date preserves the time and changing only the time preserves the date.

The first slice captures Android journal locations and displays them with the city tag on Desktop Web. Android uses foreground location permission and the device geocoder. When the geocoder cannot resolve a locality, the entry can retain coordinates without a city tag. The shared Journal API adds the lowercase city tag when it saves a named location.

#### Manual acceptance for Android journal location

Use an Android build and Desktop Web connected to the same updated FastAPI instance.

1. With Android location services enabled, open **Journal → New Entry** and allow location access. Wait for the detected place to appear, then save an entry with a distinctive title.
2. After Android syncs, refresh Desktop Web and find the entry. Confirm today’s date, the same location, and one lowercase city tag in the entry card and detail. Refresh again to confirm the saved values persist.
3. Create another entry and enter the detected city in the Tags field with a leading hash and different capitalization. After syncing, confirm desktop still shows one canonical city tag.
4. Create an entry with **Skip location**, then repeat with location permission denied or device location disabled. Confirm each entry saves and syncs without a location or a generated city tag.
5. If the device can obtain coordinates while its geocoder is unavailable, save an entry in that state. Confirm desktop shows coordinates and no generated city tag.

#### Remaining Phase 5.8 scope

Photo GPS slice implemented. Server uploads apply valid embedded EXIF GPS to the active Journal entry, and the host backfill recovers coordinates from existing originals. Web and Android maps use visible OSM tiles, dynamic bounds, and photo thumbnail markers with entry galleries. Android refreshes Journal after successful photo uploads and offline sync. Dates/times are preserved. See [photo GPS behavior and limitations](adr/002-photo-gps-journal-location.md) and [backfill operation](operations.md#recover-journal-locations-from-uploaded-photos).

Android gallery acceptance must also cover granting and denying photo-location permission, selecting a local original, and selecting a provider/cloud photo. Verify granting access retains original GPS when the provider exposes it, while denial still permits upload and shows the location-access notice.

Manual photo GPS acceptance remains pending. Upload a geotagged JPEG to a backdated entry from both clients, confirm its stored location and original date/time on both, then check the map thumbnail pin and gallery. Upload a file without GPS and confirm the location is retained. Run backfill twice and verify the second pass reports zero changes. Verify map filtering, entry links, and unavailable-photo handling. Photo-specific coordinates, reverse-geocoded city names, HEIC metadata, and GPS preservation through Android camera compression remain pending.

Desktop Journal includes a Leaflet/OpenStreetMap Map view, and Android displays visible OpenStreetMap tiles with saved-coordinate thumbnail markers and entry galleries. Both use saved entry coordinates. See [the map ADR](adr/001-web-osm-map.md). Android map pan and pinch zoom, tile continuity while gestures settle, and cross-client photo GPS behavior still need manual acceptance.

Manual map acceptance is pending on both clients. Sync located entries, confirm positions and contributor attribution, pan/zoom repeatedly, use Fit all, and open an entry from a marker. On Android, confirm the image follows the pinch focal point smoothly, tiles remain aligned, and cached imagery fills the map while sharper tiles load. Check journal/search filtering and multiple entries at one coordinate. Check an empty result and retry after a connection failure. Confirm switching views and modules repeatedly works. Existing entries without saved coordinates should be omitted.

- **Desktop creation:** Detect browser location, add the Nominatim reverse-geocode endpoint and Caddy allowlist coverage, and apply the same city-tag behavior when saving.
- **Photos:** Persist individual photo coordinates and preserve GPS during Android camera compression. Embedded GPS on gallery/web uploads already updates the Journal location.
- **Map:** Android and Web provide OSM tiles, dynamic bounds, photo thumbnail pins, and galleries at saved Journal coordinates. Manual gesture, filtering, and photo GPS acceptance remains pending.
- **Phase exit check:** Create a located Journal entry and take a geotagged camera photo on Android. Confirm that the city tag and location match on Desktop Web and that the thumbnail appears at its GPS pin in the Android Map tab. Confirm that desktop-created entries and photo uploads persist their location metadata.

### 5.9 Full-Fledged PWA (Replacing Android Client)

Consolidate Smruthi onto one installable, offline-capable, mobile-first PWA (`static/`) across desktop and phone, retiring `android/` once phone acceptance passes. See [ADR 004](adr/004-pwa-primary-client.md) for trade-offs and design rationale.

#### 5.9A Installable Mobile-First React PWA Shell & Persistent Auth

- Scaffold `frontend/` with **React + TypeScript + Vite + Tailwind CSS + `lucide-react` + `vite-plugin-pwa` (Workbox)** and bundled `leaflet` (no runtime CDN dependency).
- Generate `manifest.webmanifest` (`display: "standalone"`, `192×192` / `512×512` maskable icons, long-press `shortcuts`) and root `/sw.js` with Workbox precaching and update banner.
- Serve `frontend/dist/` from `app/main.py` (`/`, `/assets/*`, `/icons/*`, `/manifest.webmanifest`, `/sw.js`, `/workbox-*.js`) and update `deploy/oci/Smruthi.Caddyfile` + `tests/test_caddy_routes.py`.
- Build a rich visual responsive shell (desktop sidebar, mobile bottom nav, touch-sized sheets, safe-area insets, `Ctrl+K` search) with `localStorage` session persistence and migrate all 7 feature modules (`Journal`, `Records`, `Books`, `Tasks`, `Habits`, `Voice`, `Settings`), retiring legacy `static/`.
- **Exit check:** Install `https://smruthi.siritech.cc` on an Android phone from Chrome, launch standalone from the home screen, relaunch without re-entering the password, and navigate all 7 modules comfortably one-handed.

#### 5.9B Offline-First IndexedDB Cache & Sync Outbox

- Build `static/js/core/offlineStore.js` using `IndexedDB` (`entity_cache`, FIFO `sync_outbox`, and pending photo/voice blob queue) reusing the existing idempotent FastAPI UUID contracts.
- Support offline reads, offline Universal Search over cached data, live pending-sync status badge, and automatic queue flush on reconnect / app focus (plus Background Sync API where supported).
- **Exit check:** Enable airplane mode on the installed phone PWA, read existing entries, create a journal note with a photo, check in to a habit, and complete a task. Reconnect and confirm all queued mutations and attachments sync cleanly without duplicates.

#### 5.9C Web Push Reminders, Mobile Capture, `.ics` Calendar & Share Target

- **Web Push Reminders (VAPID):** Store browser push subscriptions on the server, add a FastAPI reminder dispatcher, and handle Service Worker `push` + `notificationclick` actions (`1h` / `Tomorrow` snooze).
- **Mobile Camera & Location:** Add mobile camera capture (`accept="image/*" capture`) and browser `navigator.geolocation` + Nominatim reverse-geocode fallback when mobile browsers strip EXIF GPS.
- **Add to Calendar (`.ics`):** Export downloadable `.ics` files from Tasks and Records so Android opens them directly in the system Calendar app.
- **Web Share Target:** Register `share_target` in `manifest.webmanifest` so Android's Share Sheet can send text or photos directly into a new Journal entry or Record.
- **Exit check:** Receive a scheduled task reminder as a phone notification and snooze it; capture a camera photo with location; export a task to Calendar via `.ics`; share an image from the phone gallery into Smruthi via the Android Share Sheet.

#### 5.9D Phone Cutover & `android/` Retirement

- Run end-to-end daily-driver verification on the installed phone PWA across Journal (List/Calendar/Map/Trash), Records, Books, Tasks, Habits, Voice Notes, Universal Search, Offline Sync, and Push Reminders.
- Remove `android/` and update `README.md`, `AGENTS.md`, `docs/roadmap.md`, and `docs/features.md` to PWA-only.
- **Exit check:** Confirmed daily use on phone via the installed PWA with `android/` cleanly removed and `pytest` passing.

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
