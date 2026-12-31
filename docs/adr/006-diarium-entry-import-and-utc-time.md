# ADR 006: Table-by-table Diarium import and UTC instants

- **Status:** Accepted
- **Date:** 2026-12-31

## Context

Smruthi is migrating content from a user-provided Diarium SQLite database. The source has six tables and should be consumed through Smruthi's existing domain features. Preserving the source schema or adding a general-purpose import/export format before the domain mappings are understood would couple Smruthi to the source application.

Diarium entries encode their timestamp in a large ID that decodes as a .NET DateTime tick value. Smruthi's Journal currently stores a date and time label, which is insufficient to represent an unambiguous UTC instant for imported entries and local-time PWA display.

## Decision

- Migrate one source table at a time through a host-only CLI with a read-only source adapter and a dry-run default.
- Import each mapped record through its owning Smruthi module's public contract. The Diarium slice uses stable `diarium-<source-id>` Journal IDs so later child-table slices can resolve the same entry identities and interrupted runs can resume safely.
- Add an optional canonical UTC timestamp to Journal entries. Imported entries use the timestamp as their authoritative instant, while the PWA renders its local date and time. Existing entries without the timestamp retain their current date/time behavior.
- For the first `Entries` slice, convert paragraph-only HTML to plain text with paragraph breaks, derive a title from the body when the heading is blank, and generate an empty-row placeholder title from the date plus coordinates when available. Treat `(0, 0)` as no location and discard the source rating. A future Smruthi rating feature is tracked separately.
- For the `Media` slice, map Diarium type `0` and `.jpg` blobs to Journal photo attachments. Preserve each entry's `Index` as Media `display_order`, use the source media UUID as the idempotency reference, and skip/count media whose parent Journal entry is absent.
- Defer the general portable archive/import-export contract until the table mappings are complete and reviewed.

## Consequences

- Source-specific readers remain isolated from Journal persistence and can be extended one table at a time.
- The import is safe to preview and rerun. An interrupted apply can be resumed because IDs are stable.
- The Journal schema and UI gain a canonical timestamp while preserving legacy entries with no UTC value.
- Formatting beyond paragraphs, source table semantics, attachment extraction, and a future cross-application archive contract remain to be decided in their own slices.
- Media import stores source JPEG bytes without transforming them. The source database remains read-only, and the Media module owns attachment records and files.
