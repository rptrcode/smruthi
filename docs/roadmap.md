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
2. Refresh Desktop Web and open the shared **Trash** destination. Confirm the entry appears there. Restore it and check its original journal, date, tags, and photo in the entry detail. Confirm its calendar thumbnail returns.
3. Move the entry to Trash from web. Sync Android and restore it from its existing **Journal → Trash** view. Refresh web and verify that it opens with the same attachment. If a task links to the entry, confirm the link opens the restored entry.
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
- Keep Journal's secondary views in one compact icon row, and scroll the selected calendar date into view for Day, Week, Month, Quarter, and Year modes.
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

- Run end-to-end daily-driver verification on the installed phone PWA across Journal (List/Calendar/Map), shared Trash, Records, Books, Tasks, Habits, Voice Notes, Universal Search, Offline Sync, and Push Reminders.
- Remove `android/` and update `README.md`, `AGENTS.md`, `docs/roadmap.md`, and `docs/features.md` to PWA-only.
- **Exit check:** Confirmed daily use on phone via the installed PWA with `android/` cleanly removed and `pytest` passing.

### 6 OCI samples and Colab processing

- Add an explicit **Send Sample** action. Preview the files and fields to be transferred, redact personal details where possible, and upload only the selected assets to a private bucket.
- Give the notebook short-lived read access to the selected objects. Track the sample, source record, processing status, and expiry. Apply a retention period and delete staged files when the processing window ends.
- Import outputs as drafts. Validate the output format and let the user review proposed changes such as OCR fields, suggested tags, or corrected transcripts before updating records. Keep routine transcription local because Colab runtimes can disconnect.
- **Exit check:** Send one sample, process it in Colab, review and import the result, and verify access expires.

---

## Journal Capability Parity & Portability

The Diarium feature list is mapped to Smruthi's existing modules and plans in the [Journal feature parity matrix](journal-feature-parity.md). Each capability has an implementation-difficulty estimate. Smruthi adopts useful capabilities without reproducing Diarium's pricing tiers or schema.

| Capability | Difficulty | Existing coverage and roadmap destination |
|---|---|---|
| Local owner access, app lock, and private journal | Hard | Owner authentication exists. Passkey and protected Private Journal work is in Expansion Phase 5. |
| Rich text, lists, links, and multiple entries per day | Hard | Multiple entries and cross-entity links are supported or planned. Markdown, templates, checklists, and richer safe formatting are in Expansion Phase 1. |
| Unlimited photos, video, audio, documents, and drawing attachments | Medium | Multiple attachments and the existing media types are supported. Drawing capture and media handling are added to the Journal parity backlog. |
| Tags, people, 1–5 ratings, custom trackers, and location | Medium | Tags, colored reusable definitions, and numeric trackers with editable per-entry values exist. People links and ratings remain in Expansion Phase 2, while filters remain in the Journal/Reflection backlog. |
| Timeline, calendar, map, memories, search, and filters | Medium | List, Calendar, Map, and Universal Search exist. On This Day is in Expansion Phase 4. People, rating, tracker, date, and location filters are added to the backlog. |
| Habits, templates, dictation, and daily writing reminders | Medium | Habits and voice dictation exist. Journal templates are in Expansion Phase 1. Daily writing reminders are added to that phase. |
| Camera-roll suggestions and device-calendar context | Hard | Explicit gallery selection, camera capture, and `.ics` export exist. Suggestion and read-only calendar context work requires a platform API review and is added to the parity backlog. |
| Diarium and other diary imports, local backup, and portable exports | Hard | Local backup exists. Diarium migration proceeds table by table. Other source adapters and HTML, JSON, plain-text, PDF, and DOCX exports are added to the portability backlog. |
| Personal-cloud synchronization | Hard | Local backup and planned encrypted Google Drive backup/restore are not synchronization. OneDrive, Google Drive, Dropbox, iCloud, and WebDAV sync are added as opt-in future work. |
| Connected activity feeds | Hard | No general integration framework exists. Provider-specific opt-in adapters are added to the parity backlog, subject to API, permission, and privacy review. |
| Automatic weather | Medium | Journal weather snapshots are already in Expansion Phase 4. |
| Home-screen widgets | Hard | PWA shortcuts and Share Target exist. Widget feasibility is added to the parity backlog with a platform-specific acceptance check. |
| Custom fonts and sizes | Easy | Theme and appearance settings exist. Optional Journal font controls are added to the parity backlog. |

The rating feature is planned for Smruthi. The current Diarium import slice still discards the source `Rating` column, as separately directed. The complete table-by-table import status and accepted mapping decisions are in the [parity matrix](journal-feature-parity.md).

The first four import slices are implemented and applied: 603 Diarium `Entries` rows are in Journal with UTC instants and stable IDs, all 479 `Media` blobs are stored as ordered Journal attachments, 21 `Tags` definitions plus 348 `EntryTags` relationships are imported through Journal contracts, and 79 of the 81 `Events` rows are stored as structured Journal weather metadata. Two empty events were skipped. The PWA displays condition icons and weather text with theme colors. `Templates` remain a separate mapping and implementation slice.

#### Remaining Diarium table slices

1. **Events — complete:** Applied 79 weather snapshots, skipped two empty rows, confirmed no missing parents, and reran the dry-run with zero changes. Structured weather filtering and charts remain future work.
2. **Templates — map and import:** Inspect the four Diarium templates and define how heading, HTML body, and tags map to Journal templates. Implement a dry-run-first, idempotent importer through Journal's public contract, then verify rendered template content and tags in the PWA.

### Immediate next Journal slices

After completing tag and tracker support, take these two capture capabilities up next in this order:

1. **Share from Android into Smruthi:** Accept content shared from Android apps into Smruthi, including text, links, and photos where the platform flow supports them. Define the landing behavior and PWA/native handoff during implementation.
2. **Detect people in photos:** Add support for detecting people appearing in photos and connecting the result to Smruthi's People records. Privacy, on-device versus server processing, review controls, and matching behavior remain design decisions for that slice.

### Immediate PWA priorities — today / tomorrow

Prioritize these usability fixes and tracker improvements before taking on broader expansion work. Target the React + TypeScript PWA on desktop and mobile. Keep each change within its owning feature and verify narrow mobile layouts as well as desktop.

1. **Calendar date and month/year navigation:** Implemented direct date, month, and year controls in a compact Go to date disclosure. Month/year changes preserve the selected day where possible and clamp it to the destination month when needed. Automated date-boundary tests and the production build pass. Manual phone acceptance remains: navigate across month/year boundaries, select a specific date, use Today, and confirm the displayed entries and selected date stay in sync.
2. **Habit trackers with units and linked context:** Add a tracker type and unit to habits, supporting examples such as sleep in hours, walking in steps or distance, and fasting in hours. Let check-ins capture the numeric value with its unit and associate a check-in with relevant Journal tags or linked records where applicable. Acceptance: configure each example, enter a value for a date, reopen it, and verify the unit, value, and associated context persist.
3. **Vivid theme repair:** Vivid now uses deep navy chrome, bright blue accents, and saturated blue, pink, amber, and teal Journal cards in dark mode, following the supplied rich-color reference. The theme swatch and English/Kannada descriptions are updated. Frontend tests and the production build pass. Phone acceptance remains across the shell and feature screens, including reload persistence.
4. **PWA-wide horizontal overflow, zoom, selection, and text-size settings:** Implemented persisted Compact (87%), Standard (100%), Large (125%), Extra large (150%), and Largest (175%) text-size options in Settings. Calendar compact day numbers and weekday labels use rem-based sizes and follow the same scale. The viewport configuration disables page zoom across the PWA, and shared app styles suppress page pinch gestures while preserving selection in Journal/Records/Books/Task prose and editable controls. Android system magnification remains available. No route or UI region should scroll horizontally. Primary buttons and form fields use 44px minimum targets. Phone acceptance remains for browser-installed and standalone modes, text editing/copying, no horizontal overflow, and screen-level layout at each size.
5. **Main page layout and branding:** Reduce landing-screen clutter and make Smruthi branding clear while retaining the primary actions and useful daily information. Acceptance: on 360–430px mobile and desktop, users can identify the app, find the primary action, and scan the most important content without a crowded first screen.
6. **Map preview in located Journal entries:** In the Journal entry detail, show a small OpenStreetMap view below the photo when the entry has saved coordinates. Entries without coordinates should not show an empty map area. Acceptance: open a located entry with and without a photo, confirm the map appears below the photo (or in that position when there is no photo), the marker matches the saved coordinates, OSM attribution is visible, and entries without a location remain unchanged.
7. **Mobile viewport and safe areas:** The shell already uses dynamic viewport sizing and safe-area padding. The shared visual viewport height also constrains modal sheets when the Android keyboard opens, with focused controls given scroll clearance. Galaxy A35 screenshots at a 320dp temporary display override and native 384dp show the Journal calendar grid within the viewport. Remaining acceptance covers landscape, browser chrome expanded/collapsed, keyboard visibility, all routes, and page zoom behavior.
8. **Keyboard-aware forms:** Implemented shared `visualViewport` sizing, `interactive-widget=resizes-content`, and focus scroll margins for sheets and forms. Manual acceptance remains pending. Keep the active field and primary save/submit action visible when the Android keyboard opens, especially in sheets and Journal forms. Acceptance: open the keyboard from top, middle, and bottom fields in the main forms, move between fields, and save without the keyboard obscuring the active control.
9. **Consistent touch targets:** Ensure primary controls have comfortable tap areas and avoid tightly packed icon buttons. Acceptance: use the key flows one-handed on a narrow phone and confirm adjacent actions can be tapped reliably without accidental activation.
10. **Native-feeling transitions:** Initial shared motion is implemented for PWA tab changes, dialogs, sheets, backdrops, toasts, and interactive controls. Reduced-motion preferences suppress nonessential animation, including Journal Calendar scrolling. The scroll-driven top subtopic auto-hide was replaced on mobile with a compact selected-view dropdown and vertically bounded option list, following the supplied reference. Long sheets now fill the available mobile viewport and scroll their content under a pinned heading. The first transition-guard attempt did not resolve the reported loop and is not counted as accepted. Remaining phone acceptance: verify the dropdown and sheet/keyboard interactions, transitions across tabs and sheets, reduced-motion behavior, and rapid navigation without stale overlays.
11. **Offline and sync feedback polish:** Make connection state, queued changes, sync progress, and completion easy to understand, building on existing offline caching and pending-sync indicators. Acceptance: create and edit entries offline, reconnect, and verify status changes clearly through successful sync and visible failure/retry states.
12. **Install and update flow:** The shell now exposes an accessible install action when Chrome fires `beforeinstallprompt`. The service-worker update banner uses safe-area-aware placement and 44px controls. Acceptance remains pending: test first install and a service-worker update on Android Chrome, confirming the user can understand the prompt and activate the new version without losing saved or queued work.
13. **Fast launch and screen loading:** Feature screens load on demand with a compact in-shell placeholder. React and Leaflet are separate vendor chunks. The initial JavaScript entry is about 317 KB (96 KB gzip), down from about 880 KB (251 KB gzip), and the Journal screen is a separate 63 KB chunk. The Vite 500 KB warning is resolved. On the Galaxy A35, Activity Manager reported a 158ms cold `TotalTime` and a 58ms warm `WaitTime`. Remaining acceptance: measure rendered cold/warm launches, confirm the shell appears promptly, and verify loading placeholders resolve to content or an actionable error.
14. **Android Share Target and home-screen shortcuts:** Refine existing share capture and shortcuts so they open directly into the intended Journal, Habits, or Tasks action. Acceptance: launch each shortcut and share text, a link, and a supported photo from another Android app, then verify the right destination and preserved content.
15. **Optional device feedback:** Evaluate haptic feedback for a small set of meaningful actions and improve camera capture where browser APIs permit, with graceful fallbacks on unsupported browsers. Acceptance: verify haptics can be felt for chosen actions on supported devices, can be disabled or avoided when unsupported, and camera capture still works through the standard picker.
16. **Shared recoverable Trash:** Trash is now a top-level PWA destination and currently shows recoverable Journal entries. Extend module-owned delete/restore contracts so Records, Books, Tasks, Habits, and Voice Notes can be restored from the same destination. Preserve media and dependent records, keep permanent deletion out of scope until retention behavior is defined, and avoid cross-module table access. Acceptance: delete an item in each supported module, find and restore it from shared Trash with its linked data intact, and confirm it returns to its original module while active views and search omit it during trash state.
17. **Owner-triggered backend reload:** Implemented and deployed. The PWA detects when `app/**/*.py` source on disk differs from the API startup snapshot and offers a restart action to the signed-in owner when managed restarts are enabled. The action targets only `smruthi-api.service` through a delayed systemd user timer and the PWA reloads after API recovery. Public unauthenticated restart requests return 401. Owner acceptance passed on 2027-01-01 when a backend source change triggered the banner, the owner tapped Reload service, and Smruthi returned with no pending source drift.

**Implementation guidance:** These are localized PWA changes across `frontend/src/features/journal/` (Calendar and entry map preview), `frontend/src/features/habits/` and `app/modules/habits/` (unit-based check-ins), `frontend/src/features/settings/` and `frontend/src/lib/theme.ts` (Vivid theme and text size), `frontend/src/components/AppShell.tsx` (landing layout, branding, viewport, and shell interactions), and `app/modules/system/` plus `frontend/src/components/BackendRestartBanner.tsx` (owner-triggered service reload). Reuse the existing bundled Leaflet/OpenStreetMap approach and attribution for entry previews. Update API contracts and docs alongside the habit unit changes. For zoom and selection, scope gesture suppression to app content, preserve editing within form controls, retain Android system accessibility magnification, and test both standalone and browser-installed modes. No Android feature work is planned during the PWA transition.

## Post-PWA Expansion Roadmap (Expansion Phases 1–5)

These five phases sequence the post-cutover personal memory, trips/maps, reflection, and local-intelligence capabilities on top of the unified **React + TypeScript + Vite Web PWA** (`frontend/`) and modular FastAPI + SQLite monolith (`app/modules/`). See [Planned Target Architecture](architecture.md#7-planned-target-architecture-expansion-phases-15) for module ownership, schema additions, external adapters, and OCI Caddy allowlist rules.

The [Journal capability parity table](journal-feature-parity.md) also commits the requested import/export formats, personal-cloud sync, connected feeds, custom appearance, and device-context work. Personal-cloud sync is distinct from backup and is estimated **Hard**. Provider and conflict contracts will be designed before implementation.

### Expansion Phase 1 — Daily Command Center & Frictionless Capture

Make Smruthi the fastest morning briefing and capture surface across desktop and phone. See [Overview & capture plan](overview-and-capture-plan.md) for the full schema, REST API, and protocol design.

- **Scope:**
  - **Daily Overview / "Today" Dashboard:** Compact landing view combining Today’s Tasks, Habits left today, Currently Reading book (`+10p`), Records expiring soon, and an "On This Day" memory.
  - **Universal Quick-Capture Sheet (`+` button / shortcut):** Single bottom-sheet from any tab to capture a Note, Task, Voice Memo, Photo, or Place without switching screens.
  - **Journal UX upgrades:** Daily reflection templates (*Morning Intention*, *Evening Gratitude*, *Trip Log*, *Meeting / Idea Dump*, *Weekly Review*), safe rich-text formatting, headings, ordered/unordered lists, inline checklists, stable entry links, and `#tag` autocomplete.
  - **Journal reminders and context:** Opt-in daily writing reminders, user-initiated photo context, and a read-only device-calendar context evaluation, each with PWA platform and privacy acceptance checks.
  - **Tasks UX upgrades:** Inline `+ Subtask` + drag-to-reorder, `"Next Action"` highlight per Project, custom in-app snooze/reschedule (**Next week** / **Pick date**), and reusable checklist templates (*Roadtrip Packing*, *Flight Prep*, *Monthly Reset*).
  - **Navigation & shortcuts:** PWA long-press home-screen `shortcuts` and pinned **Saved Views / Smart Filters** (e.g., *P1 Tasks*, *Expiring in 30d*, *Wishlist Books*, `#idea`).
- **Architecture & Design Required:**
  - New `app/modules/overview/` (`GET /api/overview/today`) aggregating read-only summaries via injected `Protocol` interfaces from `tasks`, `habits`, `books`, `records`, and `journal` (no cross-module SQL queries).
  - Add `task_templates` + `next_action_task_id` in `app/modules/tasks/` and `saved_views_json` in `app/modules/settings/`.
  - Add `QuickCaptureSheet` in `frontend/src/components/AppShell.tsx`, manifest `shortcuts` in `frontend/vite.config.ts`, and `/api/overview/*` to `deploy/oci/Smruthi.Caddyfile` + `tests/test_caddy_routes.py`.
- **Exit check:** Open the installed PWA to the Today dashboard, capture a Note and a Task from the Quick-Capture sheet while offline, spawn a packing Project from a checklist template, and confirm synced state across desktop and phone. *(Automated backend, frontend, Caddy route, and live HTTPS verification completed 2027-01-02; manual phone walk-through ready.)*

### Expansion Phase 2 — Connected Personal Vault (Cross-Linking, Records & Books)

Connect isolated modules into a personal memory graph with proactive renewal/lending nudges. See [Links & vault plan](links-and-vault-plan.md) for the full schema, REST API, and protocol design.

- **Scope:**
  - **Cross-Entity Linking (`Journal ↔ Records ↔ Books ↔ Tasks`):** Link Journal entries to People, Places, Items, or Books so viewing any entity surfaces all related notes.
  - **People Tags and Journal Ratings:** Link People records to Journal entries, add a 1–5 entry rating, and support rating/people filters without duplicating Records-owned People data.
  - **Auto-Reminders from Records (`expiry_or_next_date`):** Automated Web Push reminders 30 / 7 / 1 day before Document renewals, Warranties, Maintenance due dates, and Birthdays.
  - **Unified Lending Tracker & Overdue Nudges:** Combined view of lent **Items (Records)** and **Books** (borrower, date lent, 1-tap *Returned*, and 30-day overdue nudges).
  - **People Timeline & Gift History:** Track *"Last Met / Spoke"* on `Records → People` with 60-day catch-up nudges, linked Journal entries, and gifts given/received.
  - **Multi-Entry Asset & Health History:** Chronological service logs (multiple dated entries + bill photos) under one vehicle/appliance record, and doctor-visit/lab follow-up logs under `Records → Health`.
  - **Place Dish Sub-Notes & Personal Templates:** *"What I ordered / Loved / Avoid"* sub-notes on `Places`, plus lightweight Record templates for family recipes, home how-tos, and personal decisions.
  - **Books & Physical Vault Helpers:** Camera ISBN barcode scan + metadata autofill, 1-tap Book Highlight → Journal/Task promotion, and printable QR/NFC storage box labels (`location_or_storage`).
- **Architecture & Design Required:**
  - New `app/modules/links/` (`/api/links/*`) owning polymorphic `entity_links(source_type, source_id, target_type, target_id, relation_type)` with public `Protocol` contracts to prevent circular imports.
  - Add `record_events` child table under `app/modules/records/` for chronological maintenance/health/gift/dish logs.
  - Extend `app/modules/push/` scheduler to read `records` expiry windows idempotently (tracking sent `30d`/`7d`/`1d` keys).
  - Add server-side cached Open Library ISBN lookup adapter in `app/modules/books/` (explicit timeouts + retries) and PWA `BarcodeDetector` (with manual fallback).
  - Add `/api/links/*` to `deploy/oci/Smruthi.Caddyfile` + `tests/test_caddy_routes.py`.
- **Exit check:** Link a Journal entry to a Person and a Book, log two chronological Maintenance entries under one vehicle Record, scan an ISBN to add a Book, and verify a 30-day expiry Web Push reminder fires once without duplicates.

### Expansion Phase 3 — Trips, Maps & Visual Memories

Unify *Before trip (plan & compare) → During trip (follow & snap) → After trip (memory story)* on Smruthi’s bundled Leaflet OSM map. See [Trips module plan](trips-module-plan.md) for the full SQLite schema, REST API, routing adapter, and offline sync specification.

- **Scope:**
  - **Trips & Multi-Route Planner (`Route 1`, `Route 2`, …):** Multiple candidate route options per Trip covering ordered stops/waypoints on Leaflet OSM. Color-coded route overlays comparing distance, estimated drive/walk time, stop count, and day split; stop check-off (`Planned → Visited / Skipped`); and 1-tap external turn-by-turn navigation handoff (`geo:` / Google Maps / Organic Maps).
  - **Saved Places Wishlist Map:** Coordinates, category, and status (`Want to Visit` / `Visited` / `Favorite`) on `Records → Places`, filterable on the map and clickable to add straight into a Trip route.
  - **Day-by-Day Trip Itinerary & Vault Links:** Day 1 / Day 2 stop cards linked directly to hotel vouchers, permits, and tickets stored in `Records → Documents`.
  - **"Been Here / Nearby" Map Context Layer:** Toggle overlays while planning a route showing past Journal entries, saved Places, and `Records → People` near planned stops.
  - **Photo Geotag Fixer & Map Photo Tagging:** Auto-match uploaded EXIF photos to the nearest Trip stop, or tap a map point/stop to stamp coordinates onto DSLR/WhatsApp photos missing EXIF GPS.
  - **Lightweight GPX / KML Import & Export:** Import recorded `.gpx` tracks onto a Journal/Trip entry, or export a planned route as `.gpx` / `.kml` for external map apps.
  - **Auto-Grouped Trip & Event Stories + Curated Media Timeline:** Cluster away-from-home Journal entries and geotagged photos into a Trip timeline + map replay, plus a filterable cross-module photo timeline (by Year, City, or Module).
- **Architecture & Design Required:**
  - New `app/modules/trips/` (`/api/trips/*`) owning `trips`, `trip_routes` (cached encoded polyline + distance/duration summary), and `trip_stops` (ordered waypoints, day number, status, `place_record_id`, `lat`/`lon`, notes).
  - Pluggable routing adapter `app/modules/trips/routing.py` behind a `Protocol` (`osrm` / `openrouteservice` / `straight_line` offline fallback) configured in `config.yaml`, with 24h SQLite route caching, explicit timeouts, and bounded retries.
  - Pure-Python GPX/KML parser & serializer (`app/modules/trips/gpx.py`).
  - Extend `app/modules/media/` `media_attachments` with explicit `lat`, `lon`, and `location_source` (`exif` / `manual` / `trip_stop`) without mutating original image bytes.
  - Add `lat`/`lon` columns to `records` for `Places` and register `/api/trips/*` in `deploy/oci/Smruthi.Caddyfile` + `tests/test_caddy_routes.py`.
- **Exit check:** Create a Trip with `Route 1` and `Route 2`, compare both overlaid on the Leaflet map, mark stops visited, hand off one stop to an external map app, tag an untagged photo onto a stop, and export/re-import a `.gpx` route.

### Expansion Phase 4 — Reflection, Digests, Habits & Focus

Turn daily captures into calm reflection, realistic routines, and human-readable portable exports. See [Exports & digests plan](exports-and-digests-plan.md) for the full schema, REST API, and streaming export design.

- **Scope:**
  - **"On This Day" & Memory Shuffle (Spaced Resurfacing):** Past Journal entries/photos from prior years plus a random saved Book highlight ("Quote of the Day") on the Today view.
  - **Mood, Energy & Weather Stamp:** 1-tap mood/energy pills + optional auto-captured weather on Journal entries, filterable and correlated with Habits.
    - **Weather capture:** For new entries, the PWA may request foreground device location and fetch a current-conditions snapshot for those coordinates through the Journal backend. Start with Open-Meteo for personal non-commercial use, request only the fields shown in the UI, and retain the provider and observation time with the saved snapshot. Show a preview with refresh/remove controls, make capture opt-in, and allow save when permission is denied or the provider is unavailable. Keep provider credentials server-side if a keyed provider is adopted. Attribute Open-Meteo wherever its data is displayed. Evaluate IMD station observations as a future provider option if India-specific station data or warnings are needed.
  - **Custom Journal Trackers and Filters:** Owner-defined numeric or short-text tracker values (for example mood or weight) with date, tag, person, rating, tracker, and location filters.
  - **Habit Charts, Heatmap & Rest/Skip Days:** Streak/consistency charts and calendar heatmap supporting intentional rest/sick days without breaking streaks.
  - **Weekly Check-In & Monthly/Yearly "Life Digest" Export:** Guided weekly review screen plus printable/offline Markdown or PDF summaries (top photos, cities visited, books finished, habit completion rates, completed projects).
  - **Annual Reading Goal & Year-in-Books Digest:** Yearly reading target with a visual finished-books shelf and saved highlights summary.
  - **Project Idea Board (Kanban by Stage) & Focus Timer:** Projects grouped by **Idea → Active → Paused → Done** with completion bars, plus a lightweight Pomodoro/Focus timer linked to a Task or reading session.
  - **Audio-Synced Journal Entries:** Inline voice player and editable transcript embedded directly inside a Journal entry.
  - **Portable Journal Exports:** Add HTML, JSON, and plain-text exports plus PDF and DOCX alongside the streaming Markdown+Media archive. Keep formats readable and include attachments where the format supports them.
  - **Emergency Vault Sheet & Full Portable Markdown+Media Archive:** Printable emergency sheet (Documents, Health, key Contacts) plus 1-click streaming ZIP export of all Journal/Books/Records as standard Markdown + images.
- **Architecture & Design Required:**
  - Add optional `mood`, `energy`, `weather_json`, and `audio_attachment_id` fields in `app/modules/journal/`; extend `app/modules/habits/` check-ins with `status` (`done` / `skipped`) and streak/heatmap aggregation; add `focus_sessions` in `app/modules/tasks/`.
  - New `app/modules/exports/` (`/api/exports/*`) streaming Markdown/HTML-to-PDF digests and portable ZIP archives via public read protocols without buffering full media trees in RAM.
  - Add `/api/exports/*` to `deploy/oci/Smruthi.Caddyfile` + `tests/test_caddy_routes.py`.
- **Exit check:** Log mood/energy on a Journal entry with an attached voice note, mark a Habit rest day without resetting the streak, run a Focus timer on a Task, and download both a Monthly Life Digest and a Full Portable Markdown+Media ZIP.

### Expansion Phase 5 — Intelligence, Privacy & Ecosystem Polish

Add smarter bilingual/semantic retrieval, stronger privacy controls, and clean cross-app bridges. See [Intelligence & privacy plan](intelligence-and-privacy-plan.md) for the full schema, REST API, security, and search design.

- **Scope:**
  - **Voice-to-Structured Capture:** Promote dictated voice notes directly into a Project Idea outline, Book Quote, Record, or Trip Stop.
  - **Kannada + English Transliterated Search:** Phonetic/transliterated Kannada matching in Universal Search (e.g., `kuvempu` ↔ `ಕುವೆಂಪು`), paired with the dedicated local Kannada/English `faster-whisper` worker.
  - **Local Semantic Search (Embeddings):** Optional desktop-side local embeddings (`sqlite-vec` / `sentence-transformers`) so Universal Search finds concepts even when exact words differ.
  - **Smart Photo OCR & Auto-Tag/Title Drafts (Local / Phase 6 Colab):** Extract draft fields from warranty cards, IDs, prescriptions, or book pages and suggest clean titles/tags for raw voice dumps as reviewable drafts.
  - **WebAuthn / Passkey Unlock & Biometric-Locked Private Journal Book:** Fast fingerprint/FaceID PWA unlock plus step-up biometric/PIN protection for sensitive journal books (e.g., `Private`).
  - **Connected Activity Feeds:** Opt-in adapters for WorkingHours, Microsoft To Do, Todoist, GitHub, Google Fit, Apple Health, Strava, Fitbit, Trakt, Last.fm, and selected social feeds. Deliver providers individually after API availability, permissions, retention, and privacy review.
  - **PWA Appearance and Widget Parity:** Optional Journal font family/size settings and an assessment of quick-entry/memory widgets against browser and operating-system capabilities. Use install shortcuts where a true widget is unavailable.
  - **Quick Capture Review Inbox:** Hold shared Android text, photos, voice memos, and documents in one triage inbox before filing into Journal/Records/Tasks/Trips.
  - **Two-Way Calendar Sync (Opt-in):** Evaluate bidirectional calendar sync after `.ics` export usage settles.
  - **Nidhi ↔ Smruthi Bridge:** Optional reference IDs and a quick switcher linking Items, Maintenance logs, Books, and Trips in Smruthi to their purchase/trip spend in **Nidhi** (keeping all money data in Nidhi).
- **Architecture & Design Required:**
  - Extend `app/modules/auth/` with WebAuthn/Passkey registration & assertion endpoints (`POST /api/auth/passkey/*`) and add `is_locked` step-up check on `journal_books`.
  - Add optional connected-feed adapters behind small provider protocols with explicit credentials, timeouts, bounded retries, and per-provider enablement.
  - Extend `app/modules/search/` with a Kannada↔English phonetic normalizer and opt-in `semantic_search` config flag in `config.yaml` (disabled by default on low-RAM hosts).
  - New `app/modules/inbox/` (`/api/inbox/*`) staging queue for Share Target and rapid captures before promotion.
  - Add optional `external_ref` (`nidhi_tx_id` / `nidhi_tag`) columns on `records`, `books`, and `trips` (zero financial tables in Smruthi).
  - Add `/api/inbox/*` and `/api/auth/passkey/*` to `deploy/oci/Smruthi.Caddyfile` + `tests/test_caddy_routes.py`.
- **Exit check:** Unlock the PWA via Passkey, open a locked `Private` journal book with step-up auth, triage a shared photo from the Capture Inbox into a Record, search a Kannada entry via English transliteration, and verify a Nidhi deep link opens cleanly.

## References

- [Android alarm scheduling](https://developer.android.com/develop/background-work/services/alarms/schedule) and [Calendar Provider](https://developer.android.com/identity/providers/calendar-provider)
- [Browser microphone access (`getUserMedia`)](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
- [SQLite backup API](https://www.sqlite.org/backup.html) and [Google Drive authorization scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)
- [Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https) and [OpenSSH remote forwarding](https://man.openbsd.org/ssh#R)
- [OCI Object Storage security](https://docs.oracle.com/en-us/iaas/Content/Security/Reference/objectstorage_security.htm) and [Colab runtime limits](https://research.google.com/colaboratory/faq.html)
