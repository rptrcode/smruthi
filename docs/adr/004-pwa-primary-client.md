# Full-fledged PWA as primary client (replacing native Android app)

## Context

Smruthi is a single-owner self-hosted journal, memory vault, reading tracker, task organizer, and habit app. Maintaining both a native Kotlin/Jetpack Compose Android client (`android/`) and a responsive web client (`static/`) doubles feature implementation, UI maintenance, APK build/install overhead, and cross-client manual verification for every slice.

The web client already runs over public HTTPS (`https://smruthi.siritech.cc` via OCI Caddy), uses a zero-build modular ES-module frontend under `static/js/modules/`, and shares the FastAPI backend's idempotent client-UUID contracts (`tests/test_offline_idempotency.py`).

## Decision

Build a full-fledged, installable, offline-capable, mobile-first Progressive Web App (PWA) using **React + TypeScript + Vite + Tailwind CSS + `lucide-react` + `vite-plugin-pwa` (Workbox)** under `frontend/`, compiled into static assets (`frontend/dist/`) and served directly by FastAPI with zero extra Node runtime in production. This unified PWA replaces both the legacy vanilla `static/` web client and the frozen native `android/` app (retained untouched until Phase 5.9D phone acceptance passes).

Deliver the transition in four sequential slices under **Phase 5.9** in the [roadmap](../roadmap.md#59-full-fledged-pwa-replacing-android-client):

1. **5.9A — React + TypeScript + Vite PWA Shell, Rich Visual UI & Persistent Session:**
   - Scaffold `frontend/` with React, TypeScript, Vite, Tailwind CSS, `lucide-react`, bundled `leaflet` (removing CDN dependencies), and `vite-plugin-pwa` (Workbox) generating content-hashed precache manifests, `/manifest.webmanifest` (`display: "standalone"`, `192×192` / `512×512` maskable icons, long-press `shortcuts`), and root `/sw.js` with update prompts.
   - Serve `frontend/dist/` from `app/main.py` (`/`, `/assets/*`, `/icons/*`, `/manifest.webmanifest`, `/sw.js`, `/workbox-*.js`) and allow those paths in `deploy/oci/Smruthi.Caddyfile` with automated route tests.
   - Build a rich visual, mobile-first responsive shell (desktop sidebar + mobile bottom navigation bar + safe-area insets + `Ctrl+K` Universal Search + dark/light editorial theme) and migrate all 7 feature modules (`Journal`, `Records`, `Books`, `Tasks`, `Habits`, `Voice`, `Settings`) with `localStorage` session persistence, then retire legacy `static/`.
2. **5.9B — Offline-First IndexedDB Cache & Sync Outbox:**
   - Add typed `IndexedDB` persistence (`Dexie.js` / `offlineStore.ts`) mirroring `entity_cache`, FIFO `sync_outbox`, and pending photo/voice blob queues against the existing idempotent FastAPI UUID endpoints.
   - Support reactive offline reads, optimistic UI updates, offline Universal Search, live pending-sync badge, and automatic queue drain on reconnect/focus (plus Background Sync API where supported).
3. **5.9C — Mobile Hardware & Notification Parity:**
   - Add Web Push (VAPID) subscriptions and a FastAPI reminder dispatcher with custom Workbox `injectManifest` `push` and `notificationclick` snooze actions (`1h` / `Tomorrow`).
   - Add mobile camera capture (`accept="image/*" capture`) and browser `navigator.geolocation` + Nominatim reverse-geocode fallback when mobile browsers strip EXIF GPS.
   - Provide client-side `.ics` calendar export for tasks/records in place of Android `CalendarContract` intents.
   - Wire Web Share Target (`share_target`) so Android Chrome can share text and photos directly into a new Journal entry or Record.
4. **5.9D — Phone Cutover & `android/` Retirement:**
   - Complete on-phone acceptance across all core workflows, then remove `android/` and update project docs to PWA-only.

## Trade-offs

- **Pros:** One client codebase for desktop and phone; instant updates with no APK builds or sideloading; automatic feature parity across devices; leverages existing HTTPS deployment and idempotent offline APIs; supports Android home-screen installation, long-press app shortcuts, and Android Share Sheet (`share_target`).
- **Cons / Accepted Limitations:**
  - **Reminders:** Web Push requires both the desktop FastAPI host and the phone to have internet connectivity when a reminder fires, unlike Android's offline `AlarmManager` + `BOOT_COMPLETED`.
  - **Background sync:** Browsers throttle or omit background sync when the PWA is closed; queued offline writes flush reliably when the PWA is opened online.
  - **Calendar handoff:** Downloading an `.ics` file requires one extra tap to import compared to Android's native `CalendarContract` intent, and browsers cannot perform two-way local calendar reads.
  - **Native-only OS surfaces:** Android home-screen widgets and native Keystore biometric prompt are not available to PWAs (WebAuthn/Passkeys can provide biometric unlock if needed later).
  - **Camera EXIF GPS:** Mobile browsers may strip EXIF GPS on camera capture, mitigated by attaching browser `navigator.geolocation` coordinates during creation/upload.

The recommendation is to proceed sequentially through **5.9A → 5.9D** while freezing new feature work in `android/` and keeping `android/` intact until **5.9D** phone verification passes.
