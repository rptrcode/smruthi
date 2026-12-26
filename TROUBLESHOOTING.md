# Troubleshooting Guide — ಸ್ಮೃತಿ (Smruthi)

Record resolved non-trivial bugs, dependency conflicts, Android/device quirks, and environment issues here using the structure **Symptoms → Root Cause → Fix → Prevention / Verification**.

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

---

## Android camera photo capture silently fails to attach in Journal / Records / Books / Tasks

- **Symptoms:** Tapping **Camera** inside an entry's Photos section opens the system camera and takes a picture, but returning to Smruthi does not attach or upload the photo (no error shown).
- **Root Cause:** `EntityPhotosSection` used `ActivityResultContracts.TakePicturePreview()`, which omits `MediaStore.EXTRA_OUTPUT` (`FileProvider` URI) and relies on the Camera app returning an inline `Bitmap` extra. On modern Android devices/OEMs, Camera apps frequently return `null` for `TakePicturePreview()` or lose non-saved state when the background activity is recreated.
- **Fix:** Registered `androidx.core.content.FileProvider` in [AndroidManifest.xml](android/app/src/main/AndroidManifest.xml) with [file_paths.xml](android/app/src/main/res/xml/file_paths.xml) (`cacheDir/camera/`), switched `EntityPhotosSection` in [VoiceNotesSheet.kt](android/app/src/main/java/com/smruthijournal/media/VoiceNotesSheet.kt) to `ActivityResultContracts.TakePicture()` with `rememberSaveable` output path tracking, downscaled/compressed to JPEG (max 2048px, quality 85), and surfaced capture errors inline.
- **Prevention / Verification:** Always use `FileProvider` + `ActivityResultContracts.TakePicture()` (never `TakePicturePreview()`) for Android camera captures; run the [Android build checks](docs/operations.md#android-build-verification), then capture and attach a photo on a device.
