# Project Agent Guidelines — ಸ್ಮೃತಿ (Smruthi)

## Development Stage: No Backward Compatibility Required

**Smruthi is still in active early development (pre-live data). Do NOT worry about backward compatibility.**

- **Prefer clean, direct changes** over compatibility shims, legacy adapters, deprecated aliases, or fallback code paths.
- **Database schemas:** Edit schemas directly and recreate disposable local SQLite databases rather than writing incremental migration layers or preserving legacy columns/tables.
- **APIs & clients:** Update FastAPI endpoints, Pydantic schemas, Android Kotlin/Compose models, and web client contracts cleanly together without versioning or dual-format support.
- Only introduce backward-compatibility guarantees or formal data migrations once the user explicitly declares a live-data / production release gate.

## Architecture & Project Conventions

- **Backend:** Modular FastAPI monolith under `app/modules/<feature>/` (`models.py`, `schemas.py`, `repository.py`, `service.py`, `router.py`, `dependencies.py`) with shared infrastructure in `app/core/`.
- **Clients:** Native Kotlin + Jetpack Compose Android app (`android/`) and planned desktop web client (`static/js/modules/<feature>/`) sharing the same FastAPI contracts.
- **Single-owner personal app:** No multi-tenant or multi-user complexity unless explicitly requested.
- **Two-tier configuration:** Server/deployment config lives in `config.yaml` (see `config.example.yaml`, loaded via `app/core/config.py` with env overrides). User-facing app preferences live in SQLite via `app/modules/settings/` (`/api/settings`) and are edited in the app's **Settings** UI.

## Key Project Documents

Use the [documentation ownership table](README.md#documentation-ownership) to find the authoritative source for each change.

- [README.md](README.md) — Project overview and documentation index
- [docs/roadmap.md](docs/roadmap.md) — Delivery phases, target architecture, and acceptance checks
- [docs/features.md](docs/features.md) — Committed feature status catalog
- [docs/ideas.md](docs/ideas.md) — Uncommitted ideas and open design decisions
- [TROUBLESHOOTING.md](TROUBLESHOOTING.md) — Known issues, root causes, and verified fixes
