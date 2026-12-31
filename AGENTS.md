# Project Agent Guidelines — ಸ್ಮೃತಿ (Smruthi)

## Development Stage: No Backward Compatibility Required

**Smruthi is still in active early development (pre-live data). Do NOT worry about backward compatibility.**

- **Prefer clean, direct changes** over compatibility shims, legacy adapters, deprecated aliases, or fallback code paths.
- **Database schemas:** Edit schemas directly and recreate disposable local SQLite databases rather than writing incremental migration layers or preserving legacy columns/tables.
- **APIs & clients:** Update FastAPI endpoints, Pydantic schemas, Android Kotlin/Compose models, and web client contracts cleanly together without versioning or dual-format support.
- Only introduce backward-compatibility guarantees or formal data migrations once the user explicitly declares a live-data / production release gate.

## Architecture & Project Conventions

- **Backend:** Modular FastAPI monolith under `app/modules/<feature>/` (`models.py`, `schemas.py`, `repository.py`, `service.py`, `router.py`, `dependencies.py`) with shared infrastructure in `app/core/`.
- **Client (Unified React + TypeScript + Vite PWA):** Responsive Web PWA built with React, TypeScript, Vite, Tailwind CSS, `lucide-react`, and `vite-plugin-pwa` (Workbox) under `frontend/` (`frontend/dist/` served by FastAPI) is the primary client for both desktop and mobile (see [ADR 004](docs/adr/004-pwa-primary-client.md)). The legacy Kotlin + Jetpack Compose Android app (`android/`) is **frozen** and retained untouched until Phase 5.9D phone cutover acceptance passes.
- **Single-owner personal app:** No multi-tenant or multi-user complexity unless explicitly requested.
- **Configuration and UI copy:** Server/deployment config lives in `config.yaml` (see `config.example.yaml`, loaded via `app/core/config.py` with env overrides). User preference defaults live in `config/app-settings.defaults.yaml`; owner overrides are persisted by `app/modules/settings/` through `/api/settings` in `data/user-settings.yaml`. User-facing fixed UI copy belongs in `frontend/locales/{kn,en}.yaml`, with Kannada as the first-run default. Keep algorithmic/domain invariants in code unless the user gives a concrete configuration use case. Include the user settings YAML in backup and restore flows.

## Desktop & Mobile PWA Parity (Android Frozen)

- Target the responsive **Web PWA** across both desktop and narrow mobile viewports for all new features and fixes. Do **not** add new feature work to `android/` during the Phase 5.9 PWA transition unless explicitly requested.
- Preserve responsive, platform-appropriate UX across desktop (sidebar + keyboard shortcuts) and mobile (bottom navigation, touch targets, camera capture, Web Push, Share Target, `.ics` export).
- **PWA-wide horizontal overflow and zoom:** Every PWA route and viewport must have no horizontal page scrolling and no horizontally scrollable UI region. Reflow or wrap controls and content, and adapt dense tables, grids, and media layouts for narrow screens. Do not use clipping as a substitute for making content fit. Disable page zoom, including pinch zoom, throughout the PWA using the viewport configuration and supported touch behavior. Preserve Android OS-level accessibility magnification. Verify routes at 360–430px and desktop widths, check that document and relevant content containers do not exceed their visible width, and test browser and installed-PWA behavior on a phone.
- Track PWA replacement progress in [the feature catalog](docs/features.md) and [the roadmap](docs/roadmap.md#59-full-fledged-pwa-replacing-android-client).
- Follow the user's verification instructions. When acceptance is manual, document the steps and leave confirmation to the user.

## Remote Deployment for Application Changes

- Deploy every completed application-code or deployment-configuration change to the remotely accessible Smruthi environment as part of the same delivery slice, after running the relevant checks. This applies to frontend-only, backend, and combined changes.
- The desktop API serves the PWA from this checkout, and OCI exposes it through Caddy and the reverse SSH tunnel. For frontend-only changes, build `frontend/` and verify that the updated assets are served over the public HTTPS hostname. Restart `smruthi-api.service` when backend code, runtime configuration, or process-loaded assets require it. Validate and reload OCI Caddy when its configuration changes.
- **Shared OCI deployment and DNS recovery across apps:** For apps whose public routes use the shared OCI edge, the configured SSH alias `colorcode-vm` in `~/.ssh/config` is the reliable deployment and public-verification path. A local `curl` DNS failure is not proof the public app is unavailable. Check public HTTPS from OCI with `ssh colorcode-vm 'curl ... https://<app-host>/<route>'`. Deploy each app's configured OCI proxy/allowlist on `colorcode-vm` with a backup, candidate validation, install, full Caddy validation, reload, and public verification. The application service may run elsewhere, so follow that app's authoritative operations guide for its service target rather than assuming `colorcode-vm` hosts it. If the sandbox blocks SSH or service control, retry authorized actions with `require_escalated` before reporting a blocker.
- After deployment, verify public `/api/health` and a changed route or asset over HTTPS. For authenticated routes, verify the expected owner-authentication response when no session is supplied. Update `docs/operations.md` with the deployment and verification outcome when the deployment changes runtime behavior or operations.
- Do not report a change as deployed unless the public verification succeeds. If host service control, OCI access, or another required deployment capability is unavailable, state the exact blocker and the remaining deployment step. Keep local databases and source data out of deployment and commits unless the user explicitly requests them.

## Key Project Documents

Use the [documentation ownership table](README.md#documentation-ownership) to find the authoritative source for each change.

- [README.md](README.md) — Project overview and documentation index
- [docs/architecture.md](docs/architecture.md) — Living system design, module boundaries, and unified PWA architecture
- [docs/roadmap.md](docs/roadmap.md) — Delivery phases, target architecture, and acceptance checks
- [docs/features.md](docs/features.md) — Committed feature status catalog
- [docs/ideas.md](docs/ideas.md) — Uncommitted ideas and open design decisions
- [TROUBLESHOOTING.md](TROUBLESHOOTING.md) — Known issues, root causes, and verified fixes
