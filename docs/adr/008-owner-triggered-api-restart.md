# ADR 008 — Owner-triggered API restart from the PWA

## Context

Backend source can change on disk while the long-running FastAPI process still serves code loaded at startup. A frontend service-worker update cannot reload the backend process. The owner needs a visible way to apply local backend source changes without shell access.

## Decision

The `system` module fingerprints `app/**/*.py` at process startup and reports a boolean source-drift state. The PWA shows a restart action only for a signed-in owner when the deployment explicitly enables managed restart. The restart route independently validates a current owner bearer session, including when normal API authentication is disabled. It schedules a delayed `systemd --user` timer targeting only `smruthi-api.service`, allowing the request response to finish before restart. The PWA waits for health to go offline and return, then reloads.

## Trade-offs

- Source fingerprints are simple and cover modified, added, and deleted Python files. They scan the application source tree on status checks and do not detect non-Python runtime configuration changes.
- The fixed service target and opt-in environment flag constrain blast radius. Deployments using another process manager cannot use the action without a separate adapter.
- The public status endpoint exposes only two booleans. The restart endpoint requires a valid owner session and is excluded from offline mutation queuing.
- A restart briefly interrupts all API clients. The PWA waits for service recovery before reloading.
- Scheduling is idempotent within the API process, so duplicate taps or multiple tabs do not collide on the transient systemd unit name.
