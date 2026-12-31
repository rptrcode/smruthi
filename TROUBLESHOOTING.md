# Troubleshooting Guide — ಸ್ಮೃತಿ (Smruthi)

Record resolved non-trivial bugs, dependency conflicts, Android/device quirks, and environment issues here using the structure **Symptoms → Root Cause → Fix → Prevention / Verification**.

---

## Android Journal map tiles appear misaligned or flash while panning

- **Symptoms:** OpenStreetMap tiles can appear offset or redraw as the Android map viewport changes during pan or pinch gestures.
- **Root cause:** Map projection and tile placement used physical canvas pixels, while Compose rendered each 256-pixel OSM tile at 256 density-independent pixels. At higher display densities, the rendered tile and projected tile covered different map areas. Tile requests also restarted on each rapid viewport update.
- **Fix:** In [JournalMapTab.kt](android/app/src/main/java/com/smruthijournal/journal/JournalMapTab.kt), use the density-scaled tile size consistently for projection, fitting, drawing, and gesture transforms. Zoom continuously around the pinch centroid and draw cached tiles from nearby zoom levels as a scaled underlay until sharper tiles load. Debounce visible-tile requests and retain cached tiles across Fit all and Retry.
- **Verification:** Android remote build and unit tests pass. An earlier installed build rendered OSM tiles and a photo marker on the connected phone. The final install returned to owner sign-in, so continuous pinch tracking and no-blank-map behavior still need a manual check after unlocking, as recorded in [Phase 5.8](docs/roadmap.md#58-automatic-journal-location-city-tagging--geotagged-photo-map).

---

## Android Gradle D8 `OutOfMemoryError: Java heap space` during multi-variant builds

- **Symptoms:** `./gradlew assembleDebug assembleRemote` fails in `:app:mergeExtDexDebug` / `:app:mergeExtDexRemote` with `ERROR: D8: java.lang.OutOfMemoryError: Java heap space` and a Gradle daemon warning that max heap is `512 MiB` / max metaspace is `384 MiB`.
- **Root Cause:** `android/gradle.properties` omitted `org.gradle.jvmargs`, leaving Gradle on its tiny 512 MiB default heap—insufficient for D8 dex merging across Compose + `androidx.biometric` and multiple build variants.
- **Fix:** Set `org.gradle.jvmargs=-Xmx2048m -XX:MaxMetaspaceSize=512m` in [android/gradle.properties](android/gradle.properties).
- **Prevention / Verification:** Keep `org.gradle.jvmargs` configured in `android/gradle.properties` and verify with the [Android build checks](docs/operations.md#android-build-verification).

---

## Newly added API endpoints return `404` on Android `remote` / Desktop Web over OCI HTTPS

- **Symptoms:** After shipping a new backend module (e.g., `/api/books`) and restarting local `smruthi-api.service`, creating or listing items on the `remote` Android app (`https://smruthi.siritech.cc`) silently fails or shows an empty list; `curl https://smruthi.siritech.cc/api/<module>` returns `404` while `curl http://127.0.0.1:9170/api/<module>` returns `401`.
- **Root Cause:** OCI Caddy enforces a strict route allowlist in `/etc/caddy/smruthi/Smruthi.Caddyfile` (`@smruthi` path matcher). Updating `deploy/oci/Smruthi.Caddyfile` locally does not take effect remotely until copied to `colorcode-vm` and Caddy is reloaded.
- **Fix:** Deploy the updated [deploy/oci/Smruthi.Caddyfile](deploy/oci/Smruthi.Caddyfile) to `/etc/caddy/smruthi/Smruthi.Caddyfile` on `colorcode-vm`, run `sudo caddy validate --config /etc/caddy/Caddyfile`, and run `sudo systemctl reload caddy`.
- **Prevention / Verification:** After adding any new `/api/<module>` route, confirm `tests/test_caddy_routes.py` passes, deploy `Smruthi.Caddyfile` to OCI, and verify `curl -s -o /dev/null -w "%{http_code}\n" https://smruthi.siritech.cc/api/<module>` returns `401` (not `404`).

## Public hostname does not resolve from the workspace shell

- **Symptoms:** Local `curl https://smruthi.siritech.cc/...` reports `Could not resolve host`, or the workspace blocks direct outbound DNS/network access, while `ssh colorcode-vm` succeeds.
- **Root Cause:** The workspace execution environment may restrict direct DNS or network access. This does not establish that the public app or Caddy is unavailable.
- **Fix:** Use the configured OCI SSH alias to make the same HTTPS request from the edge host, for example `ssh colorcode-vm 'curl -fsS https://smruthi.siritech.cc/api/health'`. Check route status codes and asset hashes there. The OCI host runs Caddy. The API process is the desktop user service `smruthi-api.service`.
- **Prevention / Verification:** When a direct local public request fails, try the `colorcode-vm` SSH path before reporting deployment blocked. If SSH itself is blocked by the sandbox, retry the authorized check with elevated access. Record which host performed each public verification in `docs/operations.md`.

---

## Android camera photo capture silently fails to attach in Journal / Records / Books / Tasks

- **Symptoms:** Tapping **Camera** inside an entry's Photos section opens the system camera and takes a picture, but returning to Smruthi does not attach or upload the photo (no error shown).
- **Root Cause:** `EntityPhotosSection` used `ActivityResultContracts.TakePicturePreview()`, which omits `MediaStore.EXTRA_OUTPUT` (`FileProvider` URI) and relies on the Camera app returning an inline `Bitmap` extra. On modern Android devices/OEMs, Camera apps frequently return `null` for `TakePicturePreview()` or lose non-saved state when the background activity is recreated.
- **Fix:** Registered `androidx.core.content.FileProvider` in [AndroidManifest.xml](android/app/src/main/AndroidManifest.xml) with [file_paths.xml](android/app/src/main/res/xml/file_paths.xml) (`cacheDir/camera/`), switched `EntityPhotosSection` in [VoiceNotesSheet.kt](android/app/src/main/java/com/smruthijournal/media/VoiceNotesSheet.kt) to `ActivityResultContracts.TakePicture()` with `rememberSaveable` output path tracking, downscaled/compressed to JPEG (max 2048px, quality 85), and surfaced capture errors inline.
- **Prevention / Verification:** Always use `FileProvider` + `ActivityResultContracts.TakePicture()` (never `TakePicturePreview()`) for Android camera captures; run the [Android build checks](docs/operations.md#android-build-verification), then capture and attach a photo on a device.

## Android photos appear sideways or upside down

- **Symptoms:** A camera or gallery photo appears rotated in an Android attachment preview, calendar tile, or after upload.
- **Root cause:** JPEG files can store the intended rotation in EXIF metadata. Android's `BitmapFactory` decodes the pixel matrix without applying that orientation, and camera re-encoding could discard the metadata.
- **Fix:** The Android media module applies EXIF orientation before camera JPEG re-encoding and attachment thumbnail rendering via `PhotoOrientation`.
- **Verification:** Upload portrait and landscape photos from both Camera and Gallery, then check Android previews and the same attachments in Desktop Web.

## Android Journal Calendar omits newly dated entries

- **Symptoms:** A new entry appears in Journal List, but Calendar shows only months from 2024.
- **Root cause:** Calendar used fixed demo months even after Journal began saving new entries with the device date.
- **Fix:** [Journal view state](android/app/src/main/java/com/smruthijournal/journal/JournalViewModel.kt) puts the current month first and includes the months represented in the current Journal results.
- **Manual check:** Open the Calendar tab with the entry’s journal selected or with all journals shown. Confirm the current month appears and tap the entry’s date to open the entry or see that day’s entries.

## Attached photos appear in Journal detail but not on Android Calendar

- **Root cause:** Calendar rendered the entry’s built-in artwork. Uploaded photos came from the separate attachment endpoint, and today’s tile suppressed the built-in artwork.
- **Fix:** Calendar loads journal attachment metadata and displays one uploaded photo preview per day. Today’s tile keeps a highlighted border over the preview.
- **Manual check:** Attach a photo to a journal entry dated today. Return to Calendar and confirm the photo and date are both visible on today’s tile. Tap the tile to confirm it still opens that day’s entry or entry list. Repeat for a past entry with a photo.
