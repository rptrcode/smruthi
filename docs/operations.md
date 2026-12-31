# Operations

The PWA can offer an authenticated owner a backend restart action when `app/**/*.py` source has changed since API startup. The desktop user unit must set `SMRUTHI_SERVICE_RESTART_ENABLED=true`. The API schedules a delayed restart through the user systemd manager, and the PWA reloads after health checks observe recovery. This control is limited to `smruthi-api.service`; deployments using another process manager must leave the feature disabled. The route also needs to remain in the OCI Caddy allowlist and pass `tests/test_caddy_routes.py`.

On 2027-01-01, deployed the owner-triggered backend reload. Installed the updated desktop `smruthi-api.service` unit with restart support enabled, reloaded the user manager, and restarted the API. Deployed the Caddy allowlist to `colorcode-vm`, kept `/etc/caddy/smruthi/Smruthi.Caddyfile.bak-20270101-backend-reload`, validated the full Caddy configuration, and reloaded Caddy. From the OCI host, public `/api/health` and `/api/system/backend-status` returned 200, unauthenticated `POST /api/system/restart` returned 401, and `/` returned 200. Public JavaScript and CSS SHA-256 hashes matched `frontend/dist`. The owner then changed backend source, saw the PWA restart prompt, tapped it, and confirmed Smruthi returned. The desktop service is active and both local and public backend status now report `restart_required: false`. Public checks were run from `colorcode-vm` because workspace-shell DNS is restricted.


## Desktop and OCI

On 2027-01-01, deployed the PWA keyboard-aware sheet sizing, lazy feature-screen loading, Chrome install action, and safe-area-aware update banner. The shared shell reads `visualViewport` height for modal layout. React and Leaflet are separate vendor chunks, and feature screens are loaded on demand. The JavaScript entry chunk is 317 KB (96 KB gzip), down from 880 KB (251 KB gzip), with no Vite size warning. Frontend tests and the production build passed. Android Chrome acceptance for keyboard behavior, install/update, layout, touch targets, and cold/warm launch remains pending.



On 2027-01-01, refreshed dark Vivid styling to follow the supplied rich-color reference: deep navy surfaces, bright blue accents, and blue, pink, amber, and teal Journal-card gradients. Updated the theme swatch and English/Kannada description. Frontend tests and production build passed; phone visual acceptance remains pending service-worker update.

On 2027-01-01, an initial scroll-transition guard for the top toolbar did not resolve the reported hide/show loop and is not considered accepted. Mobile behavior now uses a compact selected-view dropdown with a bounded vertical option list, matching the supplied reference. The Journal Entry and other long modal sheets now fill the available mobile viewport while keeping the heading visible and scrolling the form/detail content internally. Frontend tests and production build passed. Public `/api/health` returned 200, and the public JavaScript and CSS hashes matched the local build. Keyboard form acceptance remains unverified. Earlier 320dp override and native 384dp screenshots showed the Journal calendar grid fitting the viewport. Activity Manager launch timing was 158ms cold `TotalTime` and 58ms warm `WaitTime`.

On 2027-01-01, fixed the missing Journal Entry sheet on mobile. The page-entry animation retained a transform on the containing page, which changed the containing block for its fixed backdrop and sheet. The page transition is now opacity-only, and the shared mobile sheet sizing can use the viewport. The installed Galaxy A35 showed the sheet heading and form fields after reopening the PWA. Frontend tests and production build passed, and public assets match the build. Keyboard-open acceptance remains pending.

### Deployment and public verification

The FastAPI API and PWA run on the desktop host under the user-level `smruthi-api.service`. OCI `colorcode-vm` runs Caddy and forwards allowed routes through the reverse SSH tunnel. A local workspace shell may be unable to resolve the public hostname even while the service is healthy. Use the configured SSH alias to check the public deployment from OCI instead of treating local DNS failure as an application failure:

```sh
ssh colorcode-vm 'curl -fsS https://smruthi.siritech.cc/api/health'
ssh colorcode-vm 'curl -sS -o /dev/null -w "%{http_code}\n" https://smruthi.siritech.cc/api/settings'
```

The unauthenticated settings request should return `401`. For an app deployment, install the checked-in desktop unit to `~/.config/systemd/user/smruthi-api.service` when its definition changed, run `systemctl --user daemon-reload`, restart the API when backend code or process-loaded assets changed, and verify local health. Then check public health and a changed API route or PWA asset through `colorcode-vm`. Compare public hashed JavaScript and CSS SHA-256 values with `frontend/dist` for frontend changes.

For Caddy changes, copy the app's OCI Caddyfile to a temporary path on `colorcode-vm`, validate that candidate, preserve a backup of its configured live Caddyfile, install the candidate, validate `/etc/caddy/Caddyfile`, reload Caddy, and verify `systemctl is-active caddy`. If full validation fails, restore the backup before exiting. Run public route checks from `colorcode-vm` after the reload.

On 2026-12-31, deployed the PWA mobile shell viewport, safe-area, and auto-hiding Journal subtopic row updates. The row collapses while scrolling down on narrow screens and returns while scrolling up, with keyboard focus and reduced-motion behavior preserved. It stays open near the page end to avoid scroll-height feedback and repeated flicker. The desktop API restarted successfully, the shared OCI tunnel remained active, public `/api/health` returned 200, and the public JavaScript and CSS asset hashes matched the local production build. The public health check briefly returned 502 while the API was restarting, then recovered. On-device scroll acceptance remains pending.

On 2026-12-31, deployed shared reduced-motion-aware PWA transitions for tab changes, dialogs, sheets, backdrops, toasts, and interactive controls. Journal Calendar scrolling also respects the reduced-motion preference. The sticky shell header uses an opaque surface, and the subtopic row requires 32 pixels of downward scroll to hide and 20 pixels upward to reveal, reducing flicker from small scroll reversals. Frontend tests and production build passed. Public `/api/health` returned 200, and public JavaScript and CSS hashes matched the local build. Phone motion acceptance remains pending.

On 2026-12-31, deployed the Journal weather views and compact Journal view controls to the desktop API/PWA service. Added `/api/journal/tags` and `/api/journal/tags/*` to the OCI Caddy allowlist, validated and reloaded Caddy, and verified public health `200`, authenticated Journal tag/entry routes `401` when unauthenticated, and the updated hashed PWA bundle over HTTPS. The Diarium Events data import wrote 79 weather records to the configured Journal database, skipped two empty rows, and a follow-up dry run found zero additional updates.

Deployment verified on 2026-12-27 for the Journal location and media-preview delivery. Runtime requirements were installed, the desktop API restarted successfully, and the OCI Smruthi Caddy allowlist was backed up, validated, installed, and reloaded. Public HTTPS returned 200 for the app and health endpoint, 401 for unauthenticated city-search/thumbnail requests, and web assets matching the checkout. The configured city-search provider returned a result for an explicit smoke query. All 75 Python tests, 14 Android unit tests, and debug/remote builds passed. At that deployment, Android CLI reported no online device or emulator for installation. The remote APK remains at `android/app/build/outputs/apk/remote/app-remote.apk`; device/browser acceptance remains pending in the roadmap. A local SQLite/media snapshot was created before deployment under `data/backups/`.

After the Android map zoom update, the remote APK was rebuilt with Android CLI and installed on the wireless-debugging phone. The app opened at owner sign-in after reinstall, so a live pan/pinch check of this build remains pending. The map implementation keeps cached tiles scaled during fractional zoom and requests sharper tiles after gesture updates settle. See the map acceptance steps in [Phase 5.8](roadmap.md#58-automatic-journal-location-city-tagging--geotagged-photo-map).

The [API](../deploy/desktop/smruthi-api.service) and [tunnel](../deploy/desktop/smruthi-tunnel.service) systemd user units define the desktop runtime. The API listens on desktop loopback port 9170. The tunnel uses the `smruthi-tunnel-oci` SSH profile from `~/.config/smruthi/ssh_config` and forwards OCI loopback port 19170 to that API. Check both units with `systemctl --user status smruthi-api.service smruthi-tunnel.service`.

The checked-in [Caddy allowlist](../deploy/oci/Smruthi.Caddyfile) defines which routes OCI forwards. Follow the [Caddy troubleshooting procedure](../TROUBLESHOOTING.md) to validate and reload the deployed configuration. The [route coverage test](../tests/test_caddy_routes.py) checks the repository configuration against FastAPI. Use the [roadmap](roadmap.md#1-secure-remote-access-and-recovery) to verify mobile sign-in and tunnel recovery.

## Local backup and isolated restore

Run these commands from the repository root on the desktop host. Choose unused paths for the restore database and media directory.

```sh
.venv/bin/python -m app.modules.backups snapshot
.venv/bin/python -m app.modules.backups restore /path/to/archive.tar.gz \
  --target-db /path/to/restore/smruthi.db \
  --target-media-dir /path/to/restore/media
```

Set `backup.age_recipient` in [server configuration](../config.example.yaml) to create encrypted archives with `age` installed. Pass `--age-identity /path/to/identity` when restoring an encrypted archive. The [backup CLI](../app/modules/backups/__main__.py) defines the available flags. Snapshots include `data/user-settings.yaml` alongside the database when the settings file exists. Web Settings reports existing snapshots. An isolated restore is the verification step. Track Google Drive recovery in the [feature catalog](features.md).

## Journal city search and preview configuration

Journal Edit uses the owner-authenticated `/api/journal/cities` endpoint. `geocoding_url` in server YAML or `SMRUTHI_GEOCODING_URL` selects a Nominatim-compatible search endpoint. The default is `https://nominatim.openstreetmap.org/search`. Public-provider use must remain on one API worker/instance so the shared in-process request gate limits total outbound traffic. Results cache for 24 hours in the Journal-owned `journal_city_cache` table. Search runs only after an explicit Search action and never on each keystroke. Review the [provider policy](https://operations.osmfoundation.org/policies/nominatim/) before changing deployment scale.

Generated photo previews live in `data/media/thumbnails/` under the configured media root. They are disposable derivatives of originals, generated at 128 or 256 pixels and JPEG quality 65. `/api/media/{id}/thumbnail?size=128` uses the same owner authentication as the original file. Deploy the updated Caddy allowlist for `/api/journal/cities` with the API and clients. Browser/device acceptance is recorded in [Phase 5.8](roadmap.md#58-automatic-journal-location-city-tagging--geotagged-photo-map).

## Recover Journal locations from uploaded photos

Install the project's requirements, then run `.venv/bin/python -m app.modules.media` from the repository root using the same configuration and environment as the API. It scans existing Journal photo attachments and applies the newest valid embedded GPS per active entry. It reports scanned photos, entries with usable GPS, and changed entries. Dates, times, tags, and original files are preserved. Repeat runs are idempotent when inputs are unchanged. Newly uploaded geotagged photos apply their coordinates automatically.

After the operation, refresh Desktop Web or sync Android. Entries without embedded valid GPS keep their location. A gallery app's displayed map location can live outside the file and cannot be inferred from an upload with missing GPS. See [the photo GPS decision](adr/002-photo-gps-journal-location.md).

## Android build verification

Use the shared Android SDK and CLI described in [AGENTS.md](../AGENTS.md). From the repository root:

```sh
cd android
command -v android
flock /tmp/android-projects-gradle.lock android build --build-system=gradle '?app:assembleDebug' \
  -- :app:testDebugUnitTest :app:assembleRemote
```

The Android CLI passes the tasks through to the project’s pinned Gradle wrapper. Confirm camera capture, reminders, and cross-client sync on a device using the [roadmap acceptance checks](roadmap.md#delivery-phases).
