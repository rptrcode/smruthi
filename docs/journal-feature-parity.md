# Journal Feature Parity & Import Roadmap

This document maps the user-provided Diarium capability list to Smruthi's existing modules and committed roadmap. Smruthi remains a single-owner, modular monolith with the React + TypeScript + Vite PWA as its primary client. The comparison is used to identify useful capabilities, not to reproduce Diarium's product tiers or data schema.

## Existing coverage and planned work

| Diarium capability | Difficulty | Smruthi mapping today | Roadmap work |
|---|---|---|---|
| No account, no ads | Easy | Single-owner self-hosted app with owner authentication. The product has no ad-supported tier. | Keep local owner access and ad-free operation as product principles. Do not add consumer account registration or advertising. |
| Password, PIN, or biometric app lock | Hard | Owner authentication exists. Passkey unlock and a step-up-protected Private Journal book are in Expansion Phase 5. | Extend local/session lock controls and per-book protection through the existing `auth` and `journal` modules. |
| Rich text, lists, timestamps, links, multiple entries per day | Hard | Journal supports dated entries, multiple entries per date, and links can connect entries to other entities. Markdown, checklists, and templates are planned in Expansion Phase 1. | Expand Journal authoring with safe inline formatting, headings, bullets/numbered lists, highlights, and stable entry links while retaining readable plain-text export. |
| Photos, video, audio, drawings, and documents | Medium | Shared media supports photos, video, audio, and PDFs. Entries can have multiple attachments and there is no one-attachment-per-entry product limit. | Add drawing capture/attachment and review media preview, upload limits, and recovery behavior. Keep attachments owned by `media`. |
| Tags, people tags, ratings, custom trackers, and locations | Medium | Journal now has reusable colored tag definitions, numeric trackers, editable per-entry values, and location/map support. People are represented by Records and cross-entity links are planned. Mood, energy, and weather are in Expansion Phase 4. | Add tag/people/rating filters and a 1–5 Journal rating. Link people through the Links module rather than duplicating People records. |
| Timeline, calendar, map, memories, search, and filtering | Medium | Journal list, Calendar, Map, and Universal Search exist. Search includes Journal text and tags. | Add On This Day/Memory Shuffle and filters for tags, people, rating, tracker values, and date/location. |
| Habits, templates, dictation, and writing reminders | Medium | Habits and Voice Notes with transcription exist. Journal templates are planned in Expansion Phase 1. Task and habit reminders exist, but daily writing reminders do not. | Add reusable Journal templates and an opt-in daily writing reminder through existing push/settings patterns. |
| Camera-roll suggestions and device calendar context | Hard | The PWA supports explicit camera/gallery file selection and camera capture. Browsers do not expose general photo-library enumeration. `.ics` export exists for Tasks and Records, while reading device calendar data is not implemented. | Evaluate user-initiated photo suggestions and read-only calendar context using supported platform APIs. Preserve explicit consent and document platform differences. |
| Imports, local backups, and HTML/JSON/text exports | Hard | Local SQLite/media backups exist. Diarium Entries, Media, Tags, and EntryTags have dry-run/apply paths through Journal and Media contracts. The accepted import maps 19 regular tags, 2 numeric trackers, 340 tag relationships, 8 tracker values, and preserves three source colors. Markdown/media ZIP and print-ready PDF are planned. | Continue source adapters for remaining Diarium tables and other requested diary exports. Add portable HTML, JSON, and plain-text exports, plus corresponding validated imports. |
| Cloud sync across personal storage providers | Hard | Local snapshots and encrypted Google Drive backup/restore are planned. Backup is not multi-device synchronization. | Add opt-in, conflict-aware sync adapters for OneDrive, Google Drive, Dropbox, iCloud, and WebDAV after the portable archive and ownership model are defined. |
| Connected activity feeds | Hard | No general integration framework exists. | Add opt-in, per-provider adapters for WorkingHours, Microsoft To Do, Todoist, GitHub, Google Fit, Apple Health, Strava, Fitbit, Trakt, Last.fm, and user-selected social feeds. Each adapter requires a separate permission, data-retention, and API-availability assessment. |
| Automatic weather | Medium | Journal weather snapshots are already planned in Expansion Phase 4. | Keep weather capture in that phase and make location access and automatic capture opt-in. |
| PDF and Word export | Medium | Print-ready PDF and portable Markdown/media export are planned. DOCX is not implemented. | Add explicit Journal export formats for PDF and DOCX alongside HTML, JSON, and plain text. |
| Home-screen widgets | Hard | PWA shortcuts and Share Target capture exist. Native Android is frozen until PWA cutover. | Assess quick-entry and memory widgets against supported PWA/OS capabilities. Use platform-appropriate shortcuts where a true widget is unavailable. |
| Custom fonts and sizes | Easy | Theme and accessibility-related appearance settings exist, but no Journal font controls. | Add optional font family and size preferences in the PWA settings and document platform differences. |

## Diarium database migration slices

The supplied database contains six tables. The work is intentionally staged by table so each mapping can be reviewed and accepted before the next slice.

| Source table | Rows | Target feature | Status and accepted direction |
|---|---:|---|---|
| `Entries` | 603 | Journal and Calendar | Implemented and imported. All 603 entries use stable `diarium-<source-id>` IDs and canonical UTC timestamps. Paragraph HTML becomes plain text with paragraph breaks. Empty rows get a date title plus coordinates when available. `(0, 0)` is no location. Source Rating is discarded. |
| `Media` | 479 | Journal media attachments | Implemented and imported. All 479 JPEG blobs are stored as Journal photo attachments. Per-entry `Index` is preserved, rows without an imported parent are counted and skipped, and `DiaryMediaId` provides stable rerun safety. |
| `Tags` | 21 | Journal tag and tracker definitions | Implemented and imported. 19 regular tags and 2 numeric trackers use reusable Journal definitions. Three source colors are preserved. |
| `EntryTags` | 348 | Journal tag relationships and tracker values | Implemented and imported. 340 regular relationships and 8 numeric tracker values were applied across existing Journal entries. Relationships with missing/trashed parents are skipped and reported. |
| `Events` | 81 | Journal entries | Imported. 79 non-empty type-0 weather snapshots are stored in structured Journal weather metadata and displayed in the PWA with condition icons and theme colors. Two empty rows were skipped, with no missing parents. The host CLI remains dry-run by default and is safe to rerun. |
| `Templates` | 4 | Journal templates | Awaiting user mapping decisions. |

The migration does not preserve Diarium's schema as a compatibility layer. Existing Journal `tags: string[]` remains the entry API contract, backed by reusable definitions for color and tracker metadata. Tracker values are stored as strings to preserve numeric precision and rendered with numeric controls in the PWA. Source-specific structure should be mapped into Smruthi's existing domain features. Any field without an accepted destination must be called out before its slice is implemented.

## Product and platform boundaries

- Smruthi does not add advertising or consumer account registration. Owner authentication remains available for remote access and recovery.
- The requested feature list does not establish paid/free product tiers. Features are planned according to usefulness, privacy, and implementation cost.
- Provider sync and activity-feed integrations require explicit opt-in, bounded access, and provider-specific security review.
- PWA device APIs vary. Camera/library suggestions, calendar reads, and widgets must have platform-specific acceptance criteria rather than assuming identical browser support.
