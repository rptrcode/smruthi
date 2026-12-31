# Operations

## Desktop and OCI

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
