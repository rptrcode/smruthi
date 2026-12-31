# ADR 005: YAML User Preferences and Locale Catalogs

## Status

Accepted

## Context

Smruthi has a single owner and is in early development. App preferences were stored as key/value rows in SQLite, while fixed PWA copy lived in a TypeScript object. The owner requested configurable preferences and user-displayed text in YAML, with Kannada as the default language. Calendar and task algorithms still need stable domain invariants such as seven-day weeks, twelve months, and the P1–P4 priority scale.

## Decision

- Keep server and deployment configuration in `config.yaml` with `config.example.yaml` as its template.
- Store app preference defaults in `config/app-settings.defaults.yaml` and owner overrides in `data/user-settings.yaml` through the existing `/api/settings` contract.
- Implement YAML persistence behind the settings module's repository Protocol. Write updates with atomic replacement and owner-only permissions.
- Include `data/user-settings.yaml` in snapshots when it exists and restore it with the database.
- Store fixed frontend UI copy in `frontend/locales/kn.yaml` and `frontend/locales/en.yaml`, bundle the files with Vite, and validate their key sets in the i18n module.
- Keep domain rules, algorithmic invariants, and structural data such as month counts and valid time ranges in code.

## Trade-offs

**Pros**
- Preference defaults and fixed UI copy are easy to inspect and edit in one human-readable format.
- Locale catalogs can be reviewed independently, and key validation catches missing translations during app startup.
- Preferences remain available across devices through the existing API and are recoverable with backups.
- Domain invariants do not gain unnecessary configuration paths.

**Cons**
- Preference persistence is file-based and has no multi-process transaction coordination.
- Editing a bundled locale catalog requires rebuilding and deploying the PWA.
- YAML parsing and validation add a small runtime dependency to the frontend and backend paths.

**Caveats**
- The repository lock is process-local, so this design assumes one application process owns the preference file. Revisit it if deployment becomes multi-worker.
- `data/user-settings.yaml` contains personal preferences and must remain outside version control and protected by filesystem permissions.
- User-generated content and API-provided domain values are not locale catalog entries.

## Consequences

Settings and backup APIs remain the client contract. The old SQLite settings table is no longer initialized or used. README, architecture, feature, operations, and agent guidance now describe the YAML sources of truth.
