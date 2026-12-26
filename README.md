# ಸ್ಮೃತಿ (Smruthi) — Personal Journal, Habits & Daily Tasks

A single-user personal journal, daily habit tracker, task organizer, and voice/photo memory app. Built to pair alongside **ನಿಧಿ (Nidhi)** using the same self-hosted architecture: a Kotlin and Jetpack Compose Android client, a responsive desktop web client, and a desktop-hosted FastAPI and SQLite backend.

## Documentation ownership

| Information | Authoritative source |
|---|---|
| Local setup and verification commands | This README |
| Committed feature status and remaining work | [Feature catalog](docs/features.md) |
| Delivery order, target architecture, and phase acceptance checks | [Roadmap](docs/roadmap.md) |
| Uncommitted ideas and open design questions | [Ideas](docs/ideas.md) |
| Task design and workflow rationale | [Tasks module plan](docs/tasks-module-plan.md) |
| Implementation rules and pre-live policy | [AGENTS.md](AGENTS.md) |
| Significant architecture decisions | Individual ADRs under `docs/adr/` when recorded |
| HTTP contracts | [FastAPI registration](app/main.py), module routers and schemas, and generated [local OpenAPI](http://127.0.0.1:9170/openapi.json) |
| SQLite schemas and persistence | Schema initialization and persistence code in each owning [module](app/modules) |
| Server configuration and user preferences | [Config loader](app/core/config.py), [example YAML](config.example.yaml), and [Settings module](app/modules/settings) |
| Deployment and recovery procedures | [Operations guide](docs/operations.md), backed by [deployment definitions](deploy) and the [backup CLI](app/modules/backups/__main__.py) |
| Known failures, causes, and fixes | [Troubleshooting](TROUBLESHOOTING.md) |
| Automated verification | [Python tests](tests) and [Android unit tests](android/app/src/test) |

Update the owning source in the same change and link to it from related docs. Record manual verification and outstanding acceptance steps with the affected feature or phase.

## Local setup

From the repository root with Python 3.11 or newer:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python run.py --reload
```

Open the [local web app](http://127.0.0.1:9170/) or check [API health](http://127.0.0.1:9170/api/health). Copy [config.example.yaml](config.example.yaml) to `config.yaml` before startup to customize server settings.

## Verification

Run `.venv/bin/python -m pytest` for the Python suite, including the docs and Caddy route checks. Run `.venv/bin/python -m pytest tests/test_documentation.py` for the documentation link check alone. See [Android build verification](docs/operations.md#android-build-verification) and the [roadmap](docs/roadmap.md) for device and deployment acceptance.
