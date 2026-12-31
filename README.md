# ಸ್ಮೃತಿ (Smruthi) — Personal Journal, Habits & Daily Tasks

A single-user personal journal, daily habit tracker, task organizer, and voice/photo memory app. Built to pair alongside **ನಿಧಿ (Nidhi)** using the same self-hosted FastAPI and SQLite backend, transitioning to a unified **Progressive Web App (PWA)** for both desktop and mobile (see [ADR 004](docs/adr/004-pwa-primary-client.md); legacy `android/` is retained untouched until PWA phone cutover).

## Documentation ownership

| Information | Authoritative source |
|---|---|
| Local setup and verification commands | This README |
| System design, module boundaries, and target PWA architecture | [Architecture](docs/architecture.md) |
| Committed feature status and remaining work | [Feature catalog](docs/features.md) |
| Delivery order, target architecture, and phase acceptance checks | [Roadmap](docs/roadmap.md) |
| Uncommitted ideas and open design questions | [Ideas](docs/ideas.md) |
| Task design and workflow rationale | [Tasks module plan](docs/tasks-module-plan.md) |
| Overview, quick capture & productivity design | [Overview & capture plan](docs/overview-and-capture-plan.md) |
| Cross-entity links & connected vault design | [Links & vault plan](docs/links-and-vault-plan.md) |
| Trips & multi-route planner design | [Trips module plan](docs/trips-module-plan.md) |
| Reflection, digests, habits & exports design | [Exports & digests plan](docs/exports-and-digests-plan.md) |
| Journal capability parity and Diarium migration mapping | [Journal feature parity plan](docs/journal-feature-parity.md) |
| Intelligence, privacy & ecosystem design | [Intelligence & privacy plan](docs/intelligence-and-privacy-plan.md) |
| Implementation rules and pre-live policy | [AGENTS.md](AGENTS.md) |
| Significant architecture decisions | Individual ADRs under `docs/adr/` when recorded |
| HTTP contracts | [FastAPI registration](app/main.py), module routers and schemas, and generated [local OpenAPI](http://127.0.0.1:9170/openapi.json) |
| SQLite schemas and persistence | Schema initialization and persistence code in each owning [module](app/modules) |
| Server configuration, user preferences, and UI copy | [Config loader](app/core/config.py), [example server YAML](config.example.yaml), [preference defaults](config/app-settings.defaults.yaml), [Settings module](app/modules/settings) with runtime overrides in `data/user-settings.yaml`, and [frontend locale catalogs](frontend/locales/) |
| Deployment and recovery procedures | [Operations guide](docs/operations.md), backed by [deployment definitions](deploy) and the [backup CLI](app/modules/backups/__main__.py) |
| Known failures, causes, and fixes | [Troubleshooting](TROUBLESHOOTING.md) |
| Automated verification | [Python tests](tests) and [Android unit tests](android/app/src/test) |

Update the owning source in the same change and link to it from related docs. Record manual verification and outstanding acceptance steps with the affected feature or phase.

## Local setup

From the repository root with Python 3.11 or newer:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
(cd frontend && npm install && npm run build)
.venv/bin/python run.py --reload
```

For hot-reloading frontend development, run `cd frontend && npm run dev` alongside the FastAPI backend. Open the [local web app](http://127.0.0.1:9170/) or check [API health](http://127.0.0.1:9170/api/health). Copy [config.example.yaml](config.example.yaml) to `config.yaml` before startup to customize server settings.

## Verification

Run `.venv/bin/python -m pytest` for the Python suite, including the docs and Caddy route checks. Run `.venv/bin/python -m pytest tests/test_documentation.py` for the documentation link check alone. See [Android build verification](docs/operations.md#android-build-verification) and the [roadmap](docs/roadmap.md) for device and deployment acceptance.
