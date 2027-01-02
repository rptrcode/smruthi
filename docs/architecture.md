# ಸ್ಮೃತಿ (Smruthi) — Living Architecture & Design Document

Authoritative architecture blueprint for **ಸ್ಮೃತಿ (Smruthi)**: a single-owner, self-hosted personal journal, memory vault, book tracker, task organizer, and habit app.

Smruthi uses a **unified Progressive Web App (PWA)** as its single primary client across desktop and mobile, backed by a desktop-hosted modular FastAPI + SQLite monolith exposed over HTTPS via an OCI Caddy reverse proxy. See [ADR 004](adr/004-pwa-primary-client.md) for the PWA consolidation decision, [ADR 005](adr/005-yaml-preferences-and-locales.md) for YAML preferences and locale catalogs, [ADR 008](adr/008-owner-triggered-api-restart.md) for owner-triggered API reloads, and [the roadmap](roadmap.md#59-full-fledged-pwa-replacing-android-client) for Phase 5.9 rollout status.

> **Development policy (pre-live data):** Smruthi is in active pre-release development. Update schemas, FastAPI contracts, and PWA code cleanly together without backward-compatibility shims or incremental SQLite migrations until a live-data release gate is declared.

---

## 1. System & Deployment Topology

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'background': '#ffffff', 'lineColor': '#334155'}, 'flowchart': {'curve': 'stepAfter'}}}%%
flowchart LR
    classDef client fill:#c9971a,stroke:#9a7212,color:#ffffff
    classDef gateway fill:#2563eb,stroke:#1d4ed8,color:#ffffff
    classDef service fill:#f4d03f,stroke:#c9a215,color:#1f2937
    classDef auth fill:#dc2626,stroke:#b91c1c,color:#ffffff
    classDef store fill:#2c5282,stroke:#1a365d,color:#ffffff
    classDef external fill:#0f766e,stroke:#115e59,color:#ffffff

    subgraph Clients["Primary Client: Unified Web PWA"]
        Desktop["Desktop Browser /\nInstalled PWA"]:::client
        Phone["Android Chrome\nInstalled PWA"]:::client
    end

    subgraph OCI["OCI VM (Public HTTPS Edge)"]
        Caddy["Caddy HTTPS\nsmruthi.siritech.cc\nStrict Route Allowlist"]:::gateway
        RevPort["Loopback Forward\n127.0.0.1:19170"]:::gateway
    end

    subgraph DesktopHost["Local Desktop Host (Systemd Services)"]
        subgraph Ingress["Tunnel & Auth Gate"]
            Tunnel["smruthi-tunnel.service\nReverse SSH Tunnel"]:::gateway
            AuthGuard["Owner Auth & Sessions\n(Bearer + Throttle)"]:::auth
        end

        subgraph AppCore["FastAPI Monolith (127.0.0.1:9170)"]
            Domain["Domain Modules\nJournal · Records · Books\nTasks · Habits · Search"]:::service
            MediaSvc["Media & Voice Service\nEXIF GPS · Thumbnails\nfaster-whisper"]:::service
            PushSvc["Push & Reminder Scheduler\n(VAPID, Phase 5.9C)"]:::service
            Lifecycle["System Lifecycle\nBackend source drift"]:::service
        end

        Systemd["systemd --user\nsmruthi-api.service"]:::gateway

        subgraph Persistence["Persistence & Config"]
            DB[("SQLite\ndata/smruthi_core.db")]:::store
            Media[("Local Media & Previews\ndata/media/")]:::store
            Config[("Server YAML\nconfig.yaml")]:::store
            Backups[("Encrypted Backups\ndata/backups/")]:::store
        end
    end

    subgraph External["External Services (Opt-in / Scheduled)"]
        OSM["OpenStreetMap\nTiles & Nominatim"]:::external
        WebPush["Browser Push Service\n(VAPID, Phase 5.9C)"]:::external
        GDrive["Google Drive\nAge Backups (Planned)"]:::external
        Colab["OCI Object Storage\n+ Colab (Phase 6)"]:::external
    end

    Desktop -->|HTTPS| Caddy
    Phone -->|HTTPS| Caddy
    Caddy --> RevPort
    RevPort <-->|SSH| Tunnel
    Tunnel --> AuthGuard
    AuthGuard --> Domain
    AuthGuard --> MediaSvc
    AuthGuard --> Lifecycle
    Lifecycle -.->|Schedules delayed restart| Systemd
    Domain --> DB
    Domain --> Config
    MediaSvc --> DB
    MediaSvc --> Media
    PushSvc --> DB
    Domain --> Backups
    Domain -.->|Cached city search| OSM
    Desktop -.->|Map tiles| OSM
    Phone -.->|Map tiles| OSM
    PushSvc -.->|VAPID Push| WebPush
    WebPush -.->|Notification| Phone
    Backups -.->|Age upload| GDrive
    MediaSvc -.->|Redacted samples| Colab

    style Clients fill:#ffffff,stroke:#1d5fa7,stroke-width:2px,color:#0f4c81
    style OCI fill:#ffffff,stroke:#1d5fa7,stroke-width:2px,color:#0f4c81
    style DesktopHost fill:#ffffff,stroke:#1d5fa7,stroke-width:2px,color:#0f4c81
    style External fill:#ffffff,stroke:#1d5fa7,stroke-width:2px,color:#0f4c81
    style Ingress fill:#ffffff,stroke:#2b6cb0,stroke-width:1.5px,stroke-dasharray:5 4,color:#0f4c81
    style AppCore fill:#ffffff,stroke:#2b6cb0,stroke-width:1.5px,stroke-dasharray:5 4,color:#0f4c81
    style Persistence fill:#ffffff,stroke:#2b6cb0,stroke-width:1.5px,stroke-dasharray:5 4,color:#0f4c81
```

### Runtime Components

| Component | Location | Responsibility |
|---|---|---|
| **Web PWA (Desktop & Mobile)** | `frontend/` (React + TypeScript + Vite + `vite-plugin-pwa` built to `frontend/dist/`, served by FastAPI) | Single installable rich visual client for desktop and phone: Journal, Records, Books, Tasks, Habits, Voice Notes, Universal Search, Settings, offline `IndexedDB` cache/sync, Web Push reminders, `.ics` calendar export, and Android Share Target. |
| **FastAPI Monolith** | `app/` (`smruthi-api.service`, `127.0.0.1:9170`) | Source of truth for domain rules, owner auth, REST contracts, SQLite persistence, media storage/thumbnails, city geocoding cache, voice transcription orchestration, backup status, and owner-triggered reload when backend Python source changes. |
| **Reverse SSH Tunnel** | `deploy/desktop/smruthi-tunnel.service` | Keeps a hardened `smruthi-tunnel` SSH forward open from desktop `127.0.0.1:9170` to OCI loopback `127.0.0.1:19170`. |
| **OCI Caddy Edge** | `deploy/oci/Smruthi.Caddyfile` | Terminates automatic HTTPS for `smruthi.siritech.cc` and enforces a strict path allowlist (verified by `tests/test_caddy_routes.py`), returning `404` for unlisted paths. |
| **Legacy Android Client (Frozen)** | `android/` | Retained untouched as a temporary fallback until Phase 5.9D phone acceptance passes, then removed. No new features target `android/`. |

---

## 2. Backend Architecture (Modular FastAPI Monolith)

The backend is structured as a modular monolith in [app/main.py](../app/main.py) with shared infrastructure in `app/core/` and feature-owned vertical slices under `app/modules/<feature>/`.

### Layering Convention

Each feature module follows a strict internal boundary:
- `router.py` — Thin HTTP layer; validates payloads via Pydantic `schemas.py` and delegates to `service.py`.
- `service.py` — Business rules, validation, cross-module orchestration via injected protocols (`interfaces.py`).
- `repository.py` — SQLite persistence and schema initialization for tables owned by that module.
- `models.py` / `schemas.py` — Domain dataclasses and HTTP request/response contracts.
- `dependencies.py` — FastAPI dependency wiring.

### Shared Core (`app/core/`)

- [app/core/config.py](../app/core/config.py) — Loads `config.yaml` (template: [config.example.yaml](../config.example.yaml)) with environment-variable overrides (`SMRUTHI_*`).
- [app/core/database.py](../app/core/database.py) — SQLite connection helper and transaction management.
- [app/core/exceptions.py](../app/core/exceptions.py) — Domain exceptions (`AuthenticationError`, `SignInThrottledError`, `NotFoundError`, `ConflictError`, `ExternalServiceError`) mapped to HTTP status codes in [app/main.py](../app/main.py).

### Feature Modules & Ownership (`app/modules/`)

| Module | HTTP Prefix | Ownership & Public Contracts |
|---|---|---|
| `auth` | `/api/auth/*` | Single-owner password credential, Bearer session tokens, sign-in throttling, `require_owner` FastAPI dependency, and CLI owner provisioning (`app/modules/auth/__main__.py`). |
| `overview` | `/api/overview/*` | Read-only Today Command Center aggregator (`GET /api/overview/today`) composing `tasks`, `habits`, `books`, `records`, and `journal` strictly via injected `Protocol` interfaces (zero cross-module SQL). |
| `system` | `/api/system/*` | Compares current `app/**/*.py` source with the process startup snapshot and schedules a delayed restart of the fixed `smruthi-api.service` user unit. Restart requires a valid owner Bearer session and is enabled only by the service environment. This module has no database repository because it owns no persisted domain data. |
| `journal` | `/api/journal/*` | Journal books, dated entries (legacy local date/time labels plus optional canonical UTC instants for imported entries), optional structured weather text/condition, reusable tag and numeric tracker definitions (`journal_tags`), per-entry tracker values (`journal_entry_tracker_values`), colored tags, recoverable Trash (`trashed_at`), canonical city tags, cached Nominatim city search (`city_search.py`, `geocoding.py`), and public contracts for import and photo-GPS location updates. |
| `tasks` | `/api/task-projects/*`, `/api/task-labels/*`, `/api/tasks/*` | Projects (`idea`/`active`/`paused`/`completed`), bulk project outline capture, tasks, ordered subtasks, labels, priorities (`P1`–`P4`), recurrence, reminder times, and `source_entry_id` links to Journal notes. |
| `habits` | `/api/habits/*` | Daily habits and idempotent 7-day date check-ins. |
| `records` | `/api/records/*` | Unified Personal Memory Vault (`Items`, `Documents`, `Maintenance`, `Health`, `People`, `Places`) with typed attributes JSON, expiry/next-due tracking, and task-reminder handoff. |
| `books` | `/api/books/*` | Personal library shelves, page progress, lending tracker, quotes/highlights (`book_notes`), and reading summary stats. |
| `search` | `/api/search` | Cross-entity Universal Search across active Journal entries, Records, Books, Book Notes, Tasks, and Habits. |
| `settings` | `/api/settings` | UI-configurable owner preferences with defaults in `config/app-settings.defaults.yaml` and owner overrides in `data/user-settings.yaml`, accessed through a focused repository Protocol. |
| `media` | `/api/media/*`, `/api/voice-notes/*` | UUID disk photo/audio storage (`storage.py`), `client_ref` retry deduplication, optional per-entity `display_order`, EXIF GPS extraction (`photo_metadata.py`, `photo_locations.py`), cached `128px`/`256px` JPEG thumbnails (`thumbnails.py`), and save-before-transcribe voice notes (`transcriber.py`: `stub` / `faster-whisper`). |
| `backups` | `/api/backups/status` + CLI | Versioned SQLite + `data/media/` `.tar.gz` / `.tar.gz.age` snapshot and isolated restore verification (`app/modules/backups/__main__.py`). |
| `imports` | Host CLI only | Read-only, table-by-table source adapters that map external diary records through destination modules' public contracts. Diarium `Entries`, `Tags`, `EntryTags`, and weather `Events` map into Journal, while `Media` maps into Media-owned attachments. No HTTP import endpoint or general portable import/export schema is defined yet. |
| `push` *(Planned, Phase 5.9C)* | `/api/push/*` | VAPID Web Push subscription storage and background reminder scheduler dispatching Task/Record notifications and snooze callbacks. |

---

## 3. Data, Persistence & Configuration

### Persistence Layout

- **Primary Database (`data/smruthi_core.db`):** Single SQLite database initialized during FastAPI lifespan startup (`app/main.py`). Each module owns its own tables and schema initialization.
- **Media Storage (`data/media/`):** Original uploaded photos and voice recordings stored by UUID without mutating original bytes. Cached JPEG previews (`128px` for map pins, `256px` for calendar/shared previews, EXIF-oriented with metadata stripped) are generated lazily and deleted when the parent attachment is removed.
- **Backups (`data/backups/`):** Versioned archives bundling a consistent SQLite snapshot and `data/media/`, optionally encrypted with `age` (`backup.age_recipient`).
- **User Preferences (`data/user-settings.yaml`):** Owner overrides for app defaults. Settings writes use a process-local lock, atomic file replacement, and owner-only file permissions. Backups include this file when present.
- **Offline Idempotency:** Create/sync endpoints accept client-generated UUIDs and `client_ref` keys (`tests/test_offline_idempotency.py`) so offline retries from the PWA never create duplicate entities or attachments.

### Configuration and UI Copy

1. **Server-Side YAML (`config.yaml`, gitignored; tracked template `config.example.yaml`):**
   - Infrastructure and host settings: bind `host`/`port`, `cors_origins`, `db_path`, `media_dir`, `max_upload_mb`, `geocoding_url`, `transcription` backend/model, `auth.enabled` / `session_hours`, `backup.dir` / `age_recipient`, and `dev.seed_starter_data`.
   - Never exposed for editing in the web UI.
2. **Preference Defaults and Owner Overrides (YAML via `/api/settings`):**
   - Shipped defaults live in `config/app-settings.defaults.yaml`. Settings updates from the **Settings** view are validated by the settings module and atomically stored in `data/user-settings.yaml`. This keeps app preferences separate from relational domain records while retaining one API contract for the clients. Backup archives carry the owner override file.
3. **Frontend UI Copy (YAML locale catalogs):**
   - Fixed interface text lives in `frontend/locales/kn.yaml` and `frontend/locales/en.yaml`. Vite bundles the catalogs into the PWA, and `frontend/src/lib/i18n.tsx` validates catalog keys at startup. Kannada is the first-run language. Algorithmic and domain invariants remain in code.

---

## 4. Security & Authentication Architecture

- **Single-Owner Auth:** Feature routers except `/api/health`, `/api/auth/*`, and the non-sensitive `/api/system/backend-status` are protected by `owner_guard = [Depends(auth.require_owner)]`. The restart operation performs its own mandatory owner-session check. Sign-in enforces rate limiting (`SignInThrottledError`) and issues opaque Bearer session tokens with configurable TTL (`auth.session_hours`).
- **Service Restart Control:** `/api/system/restart` explicitly verifies a current owner session even if normal API auth is disabled. The PWA only exposes the action when the owner is signed in and the service reports backend source drift. The API schedules a three-second systemd user timer for the fixed service name so the HTTP response can finish before the manager restarts the process. Deployment must opt in with `SMRUTHI_SERVICE_RESTART_ENABLED=true`.
- **PWA Session Persistence (Phase 5.9A):** The PWA persists the owner Bearer token in `localStorage` (replacing `sessionStorage`) so closing and reopening the installed standalone PWA on mobile does not force re-login. Optional WebAuthn/Passkey unlock is tracked as a follow-on.
- **Network Edge Hardening:** The desktop API binds strictly to `127.0.0.1:9170` and is only reachable publicly through OCI Caddy (`smruthi.siritech.cc`) over automatic HTTPS. Caddy enforces an explicit route allowlist (`deploy/oci/Smruthi.Caddyfile`) verified by automated tests (`tests/test_caddy_routes.py`), including `/manifest.webmanifest` and `/sw.js` in Phase 5.9A.
- **Web Push Security (Phase 5.9C):** Push subscriptions are authenticated per-owner, signed with server-held VAPID keys in `config.yaml`, and push payloads carry minimal metadata to avoid leaking private journal text through push relays.

---

## 5. Client Architecture — Unified Web PWA (`frontend/`)

The frontend is a **React + TypeScript + Vite + Tailwind CSS + `lucide-react` + `vite-plugin-pwa` (Workbox)** application under `frontend/`, compiled at build time into `frontend/dist/` and served directly by FastAPI with zero Node runtime in production. It delivers a rich visual editorial interface across desktop (collapsible sidebar + `Ctrl+K` command search) and mobile (installed standalone PWA with bottom navigation, touch-sized sheets, and safe-area insets).

### Frontend Module Structure (`frontend/src/`)

- **App Shell & Components (`frontend/src/components/`):** `AppShell.tsx` (responsive desktop sidebar + mobile bottom nav, with a slim brand row, primary toolbar row, wrapping module subtopic controls, and toast), `SubtopicStrip.tsx` for shared module controls, `AuthGate.tsx`, `UniversalSearchModal.tsx`, `PwaUpdateBanner.tsx`, and owner-visible `BackendRestartBanner.tsx` when backend source changes need a service restart.
- **Shared Core (`frontend/src/lib/`, `frontend/src/types/`):** Typed `apiClient.ts` (`localStorage` persistent Bearer auth, `apiGet`/`apiPost`/`apiPut`/`apiDelete`/`apiUpload`/`apiFetchBlobUrl`) and shared API schemas in `types/api.ts`.
- **Feature Modules (`frontend/src/features/<feature>/`):** Typed React components & hooks mirroring backend modules (`journal` with bundled Leaflet OSM Map/Calendar/City/Trash, `records`, `books`, `tasks`, `habits`, `voice`, `settings`).

### Phase 5.9 PWA Architecture (React + TypeScript + Vite + Workbox)

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'background': '#ffffff', 'lineColor': '#334155'}, 'flowchart': {'curve': 'stepAfter'}}}%%
flowchart LR
    classDef client fill:#c9971a,stroke:#9a7212,color:#ffffff
    classDef gateway fill:#2563eb,stroke:#1d4ed8,color:#ffffff
    classDef service fill:#f4d03f,stroke:#c9a215,color:#1f2937
    classDef auth fill:#dc2626,stroke:#b91c1c,color:#ffffff
    classDef store fill:#2c5282,stroke:#1a365d,color:#ffffff
    classDef external fill:#0f766e,stroke:#115e59,color:#ffffff

    subgraph PWA["Unified Web PWA (React + TypeScript + Vite)"]
        subgraph Entry["App Shell & Platform Entry"]
            Manifest["manifest.webmanifest (vite-plugin-pwa)\nStandalone · Icons · Shortcuts · Share Target"]:::client
            UI["Rich Visual React UI (Tailwind + Lucide)\nDesktop Sidebar / Mobile Bottom Nav\nSafe-Area Insets & Dark/Light Theme"]:::client
            Locale["Bundled YAML UI Copy\nKannada / English"]:::service
        end

        subgraph Modules["Typed Feature Modules (frontend/src/features/)"]
            Ctrl["Feature Views & Hooks\nJournal (Leaflet) · Records · Books\nTasks · Habits · Voice · Search"]:::service
            Device["Web Platform APIs (5.9C)\nCamera · Geolocation\nMediaRecorder · .ics Export"]:::service
        end

        subgraph SyncLayer["Auth, Sync & Workbox Service Worker"]
            API["apiClient.ts\nBearer Auth (localStorage)\nOnline / Offline Router"]:::auth
            IDB[("IndexedDB / Dexie (5.9B)\nentity_cache · sync_outbox\npending media blobs")]:::store
            SW["Workbox Service Worker (/sw.js)\nContent-Hashed Precache · Bundled Leaflet\nBackground Sync · Push & Snooze"]:::gateway
        end
    end

    subgraph Backend["FastAPI Edge"]
        RemoteAPI["HTTPS REST & Media API\nsmruthi.siritech.cc"]:::external
    end

    Manifest --> UI
    Locale --> UI
    UI --> Ctrl
    Ctrl --> Device
    Ctrl --> API
    API --> IDB
    API <--> SW
    SW <-->|HTTPS JSON / Media| RemoteAPI

    style PWA fill:#ffffff,stroke:#1d5fa7,stroke-width:2px,color:#0f4c81
    style Backend fill:#ffffff,stroke:#1d5fa7,stroke-width:2px,color:#0f4c81
    style Entry fill:#ffffff,stroke:#2b6cb0,stroke-width:1.5px,stroke-dasharray:5 4,color:#0f4c81
    style Modules fill:#ffffff,stroke:#2b6cb0,stroke-width:1.5px,stroke-dasharray:5 4,color:#0f4c81
    style SyncLayer fill:#ffffff,stroke:#2b6cb0,stroke-width:1.5px,stroke-dasharray:5 4,color:#0f4c81
```

1. **Installable Mobile-First React PWA (Phase 5.9A):**
   - Vite + `vite-plugin-pwa` (Workbox) builds `frontend/dist/` with content-hashed assets, `manifest.webmanifest` (`display: "standalone"`, `192×192` / `512×512` maskable icons, long-press `shortcuts`), root `/sw.js`, and bundled `leaflet` (no CDN dependency).
   - Responsive rich visual UI with desktop sidebar, mobile bottom nav (`Journal | Records | Books | Tasks | Habits` + Search + Settings), and `env(safe-area-inset-*)` support.
2. **Offline-First Storage & Sync (Phase 5.9B):**
   - Typed `IndexedDB` store (`Dexie.js`) with `entity_cache`, FIFO `sync_outbox`, and pending photo/voice blobs.
   - Reactive offline reads, optimistic UI updates, offline Universal Search, live pending-sync badge, and automatic queue drain on reconnect/focus.
3. **Mobile Hardware & Notification Parity (Phase 5.9C):**
   - **Web Push (VAPID):** Workbox `injectManifest` `push` + `notificationclick` (`1h` / `Tomorrow` snooze).
   - **Camera & Geolocation:** `<input type="file" accept="image/*" capture>` paired with `navigator.geolocation` + Nominatim reverse-geocode fallback when browsers strip EXIF GPS.
   - **Calendar Export:** Client-side `.ics` download for Tasks and Records.
   - **Share Target:** `share_target` manifest entry accepting shared text/photos from Android's Share Sheet into a new Journal entry or Record.

---

## 6. Core Data & Sequence Flows

### Photo Upload, EXIF GPS & Cached Thumbnails
1. Client uploads an image to `POST /api/media/upload` with `entity_type`, `entity_id`, and an idempotent `client_ref`.
2. `media` stores original bytes by UUID under `data/media/` and extracts embedded EXIF GPS via Pillow without modifying the file.
3. If attached to an active Journal entry and GPS is present, `media` calls `journal`'s injected location interface to update entry coordinates (preserving dates, times, and user tags).
4. Map pins (`128px`) and Calendar tiles (`256px`) request `GET /api/media/{id}/thumbnail?size=...`, which lazily generates and caches EXIF-oriented, metadata-stripped JPEGs.

### Diarium Entry Migration
1. The host-only import CLI opens the provided Diarium SQLite file read-only and validates the selected source table.
2. The import service maps accepted fields into Journal requests, using stable namespaced entry IDs and a canonical UTC timestamp for imported instants.
3. The importer calls Journal's public contract. It does not query or mutate Journal-owned tables directly, and a dry run is the default.
4. Additional source tables are reviewed and migrated as separate slices after their meaning and target feature are accepted.

### Diarium Event Migration
1. The host-only CLI reads `Events` in stable source-ID order and currently accepts source type `0`, identified in the supplied database as weather snapshots.
2. Non-empty event content and its optional condition tag are stored as structured Journal weather metadata on the matching active entry through Journal's public update contract. Missing/trashed parents and empty rows are reported.
3. Equality checks make reruns safe. The PWA renders a condition icon and source weather text using theme colors. This first slice does not add weather-based filtering or charts.

### Diarium Media Migration
1. The host-only import CLI reads `Media` blobs in source-entry and `Index` order from the read-only database.
2. The import service resolves each source entry to its stable `diarium-<source-id>` Journal ID. Rows without a matching Journal entry are skipped and counted.
3. Media owns file storage and attachment persistence through its public import contract. `DiaryMediaId` is the stable import reference, and `display_order` preserves the source `Index` for Journal attachments.
4. The CLI defaults to dry-run and reports source, existing, and skipped counts before an apply run.

### Diarium Tag and Tracker Migration
1. The host-only CLI reads `Tags` and `EntryTags` from the read-only source database. Diarium type 0 maps to a reusable Journal tag and type 2 maps to a numeric tracker.
2. Journal owns definitions and entry values. Existing `tags: string[]` remains the entry API contract, while `journal_tags` stores stable definitions and optional colors, and `journal_entry_tracker_values` stores tracker values losslessly as strings.
3. The importer uses stable `diarium-tag-<source-id>` definition IDs, merges labels and tracker values through Journal's public contract, and reports relationships whose Journal parent is missing or trashed.
4. The PWA provides a reusable definition manager, colored tag chips, and numeric controls for entry tracker values. Android remains frozen under the PWA transition.

### Voice Note Save-Before-Transcribe
1. PWA records audio via browser `MediaRecorder` over HTTPS and uploads to `POST /api/voice-notes`.
2. Backend persists the audio file and database record *before* scheduling local transcription (`stub` or `faster-whisper`).
3. Failed transcriptions retain the audio for retry; completed transcripts can be edited and promoted to a Journal entry or Task.

### Offline-First Mutation Sync (Phase 5.9B)
1. When offline, the PWA generates a client UUID, updates `IndexedDB` `entity_cache` optimistically, and appends the operation (or media blob) to FIFO `sync_outbox`.
2. On reconnect or app focus, the outbox drains sequentially against the idempotent FastAPI endpoints; server responses reconcile local cache state and clear completed outbox entries.

### User Preference Updates
1. The Settings view sends validated preference changes through `/api/settings`.
2. The settings service uses its repository Protocol to merge shipped YAML defaults with owner overrides and atomically persist the updated override file.
3. The API response becomes the client session state. Local storage retains only startup/offline display caches, not the source of truth.

### Owner-Triggered Backend Reload
1. The system lifecycle service captures a content fingerprint of `app/**/*.py` at API startup and reports only whether the current source differs.
2. The signed-in PWA polls `/api/system/backend-status` and displays a restart control only when source drift exists and the deployment opted into managed restarts.
3. The owner POSTs `/api/system/restart`. The backend schedules the fixed user service restart through a delayed systemd timer, and the PWA reloads after health checks observe the process restart and recovery.

---

## 7. Planned Target Architecture (Expansion Phases 1–5)

Post-cutover capabilities ([Expansion Phases 1–5](roadmap.md#post-pwa-expansion-roadmap-expansion-phases-15)) extend Smruthi inside the **same single-owner modular FastAPI + SQLite monolith and unified Web PWA**—no microservices, no multi-tenant complexity, and no financial tables (money stays in **Nidhi**).

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'background': '#ffffff', 'lineColor': '#334155'}, 'flowchart': {'curve': 'stepAfter'}}}%%
flowchart LR
    classDef client fill:#c9971a,stroke:#9a7212,color:#ffffff
    classDef gateway fill:#2563eb,stroke:#1d4ed8,color:#ffffff
    classDef service fill:#f4d03f,stroke:#c9a215,color:#1f2937
    classDef auth fill:#dc2626,stroke:#b91c1c,color:#ffffff
    classDef store fill:#2c5282,stroke:#1a365d,color:#ffffff
    classDef external fill:#0f766e,stroke:#115e59,color:#ffffff

    subgraph PWA["Unified Web PWA (Desktop & Mobile)"]
        Shell["Today Dashboard · Quick Capture\nSaved Views · Passkey Unlock"]:::client
        Views["Feature Views\nJournal · Records · Books · Tasks\nHabits · Trips Map · Digests · Inbox"]:::client
    end

    subgraph Edge["OCI Caddy Edge"]
        Allowlist["Strict Route Allowlist\n+/api/overview, /api/links,\n/api/trips, /api/exports, /api/inbox"]:::gateway
    end

    subgraph Monolith["FastAPI Modular Monolith (127.0.0.1:9170)"]
        subgraph Security["Auth & Step-Up"]
            Passkey["Owner Auth + WebAuthn\nPrivate Book Step-Up"]:::auth
        end

        subgraph ExistingCore["Core Domain Modules"]
            CoreMods["journal · records (+events)\nbooks (+ISBN) · tasks (+templates)\nhabits (+skip) · media (+photo GPS)"]:::service
            SearchPush["search (Kannada + opt-in vec)\npush (Task + Record expiry)"]:::service
        end

        subgraph ExpansionMods["New Expansion Modules"]
            Overview["overview\n(Protocol Aggregator)"]:::service
            Links["links\n(Polymorphic Graph)"]:::service
            Trips["trips\n(Routes · Stops · GPX)"]:::service
            ExportsInbox["exports (Digest/ZIP)\ninbox (Capture Triage)"]:::service
        end

        subgraph Stores["Local Persistence & Config"]
            SQLite[("SQLite\nsmruthi_core.db\n+ opt-in sqlite-vec")]:::store
            MediaFS[("data/media/\nOriginals & Previews")]:::store
            YAML[("config.yaml\nRouting · Embeddings")]:::store
        end
    end

    subgraph External["External Adapters (Timeouts + Cache)"]
        Routing["OSRM / OpenRouteService\n(24h Cache + Offline Fallback)"]:::external
        OpenLib["Open Library API\n(Cached ISBN Lookup)"]:::external
        ExtNav["External Map Apps\n(geo: / Google / Organic Maps)"]:::external
        NidhiColab["Nidhi Deep Links &\nOCI/Colab OCR Drafts"]:::external
    end

    Shell --> Allowlist
    Views --> Allowlist
    Views -.->|Turn-by-turn handoff| ExtNav
    Allowlist --> Passkey
    Passkey --> CoreMods
    Passkey --> ExpansionMods
    Overview -.->|Protocols only| CoreMods
    Links -.->|Protocols only| CoreMods
    ExportsInbox -.->|Protocols only| CoreMods
    CoreMods --> SQLite
    CoreMods --> MediaFS
    SearchPush --> SQLite
    ExpansionMods --> SQLite
    ExpansionMods --> YAML
    Trips -.->|Pluggable Protocol| Routing
    CoreMods -.->|Server proxy| OpenLib
    CoreMods -.->|Reference IDs / Drafts| NidhiColab

    style PWA fill:#ffffff,stroke:#1d5fa7,stroke-width:2px,color:#0f4c81
    style Edge fill:#ffffff,stroke:#1d5fa7,stroke-width:2px,color:#0f4c81
    style Monolith fill:#ffffff,stroke:#1d5fa7,stroke-width:2px,color:#0f4c81
    style External fill:#ffffff,stroke:#1d5fa7,stroke-width:2px,color:#0f4c81
    style Security fill:#ffffff,stroke:#2b6cb0,stroke-width:1.5px,stroke-dasharray:5 4,color:#0f4c81
    style ExistingCore fill:#ffffff,stroke:#2b6cb0,stroke-width:1.5px,stroke-dasharray:5 4,color:#0f4c81
    style ExpansionMods fill:#ffffff,stroke:#2b6cb0,stroke-width:1.5px,stroke-dasharray:5 4,color:#0f4c81
    style Stores fill:#ffffff,stroke:#2b6cb0,stroke-width:1.5px,stroke-dasharray:5 4,color:#0f4c81
```

### New Modules, Schema Extensions & Config Additions

| Phase | Module / Surface | Owned Tables / Schema Changes | Protocols, Adapters & Config (`config.yaml`) |
|---|---|---|---|
| **Expansion Phase 1** | `app/modules/overview/` (`GET /api/overview/today`, see [Overview & capture plan](overview-and-capture-plan.md)), `tasks`, `settings` | `task_templates`, `next_action_task_id` (`tasks`); `saved_views_json` (`settings`) | `overview` reads other modules strictly via injected `Protocol`s; zero cross-module SQL joins. |
| **Expansion Phase 2** | `app/modules/links/` (`/api/links/*`, see [Links & vault plan](links-and-vault-plan.md)), `records`, `books`, `push` | `entity_links` (`links`); `record_events` (`records`); idempotent expiry push keys (`push`) | Polymorphic link `Protocol` avoids circular imports; server-side cached Open Library ISBN adapter with timeouts/retries. |
| **Expansion Phase 3** | `app/modules/trips/` (`/api/trips/*`, see [Trips module plan](trips-module-plan.md)), `media`, `records` | `trips`, `trip_routes`, `trip_stops`, `route_cache` (`trips`); `lat`/`lon`/`location_source` (`media_attachments`); `lat`/`lon` (`records`) | Pluggable `RoutingProvider` `Protocol` (`osrm` / `openrouteservice` / `straight_line` fallback) configured in `config.yaml`; pure-Python GPX/KML parser; URL handoff for external turn-by-turn nav. |
| **Expansion Phase 4** | `app/modules/exports/` (`/api/exports/*`, see [Exports & digests plan](exports-and-digests-plan.md)), `journal`, `habits`, `tasks` | `mood`/`energy`/`weather_json`/`audio_attachment_id` (`journal`); `status` (`done`/`skipped`) (`habits`); `focus_sessions` (`tasks`) | Streaming Markdown/PDF/ZIP archive generators reading through module protocols without buffering full media trees in memory. |
| **Expansion Phase 5** | `app/modules/inbox/` (`/api/inbox/*`, see [Intelligence & privacy plan](intelligence-and-privacy-plan.md)), `auth`, `search`, `journal` | `inbox_items` (`inbox`); WebAuthn credentials (`auth`); `is_locked` (`journal_books`); optional `external_ref` (`records`/`books`/`trips`) | WebAuthn Passkey + Private Book step-up; Kannada↔English phonetic normalizer; opt-in `semantic_search` (`sqlite-vec`) toggle in `config.yaml`. |

### Architectural Guardrails for Expansion Phases
- **Strict module boundaries:** `overview`, `links`, and `exports` must compose other modules only through public `__init__.py` / `interfaces.py` contracts—never by querying another module's SQLite tables directly.
- **Resilient external I/O:** Every external call (routing APIs, Open Library, weather, Nominatim) runs server-side behind a `Protocol` with explicit timeouts, bounded retries, SQLite caching, and offline fallback.
- **Deliberate product boundaries:** Turn-by-turn GPS navigation is handed off via `geo:` / map URLs; continuous 24/7 location tracking, full camera-roll DAM, sports telemetry, group collaboration, and personal finance (**Nidhi**) remain separate apps (tracked in `/home/sptr/code/docs/separate-app-ideas.md`).
- **Edge allowlist parity:** Every new `/api/*` prefix (`/api/overview/*`, `/api/links/*`, `/api/trips/*`, `/api/exports/*`, `/api/inbox/*`, `/api/auth/passkey/*`) must be added to `deploy/oci/Smruthi.Caddyfile` and verified by `tests/test_caddy_routes.py` in the same delivery slice.

---

## 8. Architecture Decision Log (`docs/adr/`)

| ADR | Title | Summary |
|---|---|---|
| [ADR 001](adr/001-web-osm-map.md) | Journal maps with Leaflet and OpenStreetMap | Uses Leaflet + standard HTTPS OSM raster tiles with visible attribution and saved Journal entry coordinates. *(Phase 5.9A self-hosts Leaflet assets for offline PWA use.)* |
| [ADR 002](adr/002-photo-gps-journal-location.md) | Photo GPS as the Journal location source | Extracts EXIF GPS on upload via Pillow without mutating originals and updates active Journal entry coordinates via a Journal-owned protocol. |
| [ADR 003](adr/003-city-search-and-media-previews.md) | Manual Journal city selection and cached photo previews | Adds rate-limited, 24h-cached Nominatim city search (`GET /api/journal/cities`) and cached `128px`/`256px` JPEG thumbnail endpoints (`GET /api/media/{id}/thumbnail`). |
| [ADR 004](adr/004-pwa-primary-client.md) | Full-fledged PWA as primary client | Consolidates Smruthi onto a single installable, offline-capable Web PWA (Phases 5.9A–5.9D), freezing `android/` until phone cutover acceptance passes. |
| [ADR 005](adr/005-yaml-preferences-and-locales.md) | YAML user preferences and locale catalogs | Stores preference defaults and owner overrides in YAML, bundles Kannada and English UI copy as YAML locale catalogs, and keeps algorithmic invariants in code. |
| [ADR 006](adr/006-diarium-entry-import-and-utc-time.md) | Table-by-table Diarium import and UTC instants | Maps source tables through Journal and Media contracts, keeps the source database read-only, and defers a general portable archive contract. |
| [ADR 007](adr/007-journal-tag-catalog-and-trackers.md) | Journal tag catalog and numeric trackers | Adds reusable Journal-owned tag/tracker definitions, keeps entry tag labels stable, stores editable numeric tracker values, and maps Diarium relationships through the Journal contract. |
| [ADR 008](adr/008-owner-triggered-api-restart.md) | Owner-triggered API restart from the PWA | Detects backend source drift and allows a signed-in owner to schedule a delayed restart of the fixed systemd user service. |
