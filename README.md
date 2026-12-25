# ಸ್ಮೃತಿ (Smruthi) — Personal Journal, Habits & Daily Tasks

A single-user personal journal, daily habit tracker, task organizer, and voice/photo memory app. Built to pair alongside **ನಿಧಿ (Nidhi)** using the same self-hosted architecture: a Kotlin and Jetpack Compose Android client, a responsive desktop web client, and a desktop-hosted FastAPI and SQLite backend.

## Documentation

| Document | Purpose |
|---|---|
| [AGENTS.md](AGENTS.md) | Project-level agent guidelines and development rules |
| [docs/roadmap.md](docs/roadmap.md) | Delivery phases (`0`–`6`), target architecture, and acceptance checks |
| [docs/features.md](docs/features.md) | Master status catalog of committed features by area |
| [docs/tasks-module-plan.md](docs/tasks-module-plan.md) | Design blueprint for `app/modules/tasks/` (projects, tasks, subtasks, labels) |
| [docs/ideas.md](docs/ideas.md) | Uncommitted / future ideas and open design decisions |
| [TROUBLESHOOTING.md](TROUBLESHOOTING.md) | Known issues, root causes, and verified fixes |

## Planned Architecture

- **Backend:** Modular FastAPI monolith (`app/modules/<feature>/`, `app/core/`, `app/main.py`) with SQLite persistence, local attachment storage, and a local background worker for voice transcription and backups.
- **Android:** Native Kotlin and Jetpack Compose for daily journaling, one-tap habit check-ins, personal tasks, native item photos, microphone voice notes, and local notification scheduling.
- **Desktop Web:** Responsive native ES module web client (`static/js/modules/<feature>/`) sharing the same FastAPI contracts, including browser voice recording over HTTPS.
- **Remote Access & Recovery:** Public HTTPS via OCI VM + Caddy + reverse SSH tunnel to the desktop loopback port, with age-encrypted Google Drive backups covering both SQLite records and media attachments.

## Status

Smruthi is in **active early development (pre-live data)**—backward compatibility is not maintained yet, and schemas, APIs, and client models may change freely without migration shims. See [docs/roadmap.md](docs/roadmap.md) for delivery phases and [AGENTS.md](AGENTS.md) for development guidelines.

## Troubleshooting

See [TROUBLESHOOTING.md](TROUBLESHOOTING.md) for known issues, root causes, and fixes.
