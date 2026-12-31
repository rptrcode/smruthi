# ADR 007 — Journal tag catalog and numeric trackers

## Context

Journal entries already expose `tags: string[]`, and location handling adds city labels to that list. Diarium adds reusable tag definitions with optional colors and type-2 trackers with per-entry values. The migration also needs stable references and safe reruns while keeping source access read-only.

## Decision

- Keep `tags: string[]` in Journal entry requests and responses.
- Add Journal-owned reusable definitions with `tag` or `tracker` kind and optional color for regular tags.
- Store tracker values as strings in Journal persistence to retain their source precision. The PWA presents numeric controls and validates finite numbers.
- Expose definition management and entry tracker values through Journal APIs and the PWA.
- Import Diarium definitions with stable source IDs and merge regular tag names and tracker values through the Journal public contract.
- Skip and report relationships whose Journal entry is missing or trashed. Keep the source database read-only and the host CLI dry-run by default.

## Trade-offs

The existing tag-label API remains simple and city-tag behavior continues to work. Definition metadata is now normalized and can be reused by the UI and import flow. Tracker values remain precise and editable, though consumers that want arithmetic must parse the validated numeric string. This slice supports numeric trackers only. People links, ratings, and filtering are separate roadmap work.
