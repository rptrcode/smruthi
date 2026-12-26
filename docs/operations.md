# Operations

## Desktop and OCI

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

Set `backup.age_recipient` in [server configuration](../config.example.yaml) to create encrypted archives with `age` installed. Pass `--age-identity /path/to/identity` when restoring an encrypted archive. The [backup CLI](../app/modules/backups/__main__.py) defines the available flags. Web Settings reports existing snapshots. An isolated restore is the verification step. Track Google Drive recovery in the [feature catalog](features.md).

## Android build verification

Use the shared Android SDK and CLI described in [AGENTS.md](../AGENTS.md). From the repository root:

```sh
cd android
command -v android
flock /tmp/android-projects-gradle.lock android build --build-system=gradle '?app:assembleDebug' \
  -- :app:testDebugUnitTest :app:assembleRemote
```

The Android CLI passes the tasks through to the project’s pinned Gradle wrapper. Confirm camera capture, reminders, and cross-client sync on a device using the [roadmap acceptance checks](roadmap.md#delivery-phases).
