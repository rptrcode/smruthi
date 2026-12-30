# Cross-Entity Links & Connected Vault Module Design

Design and implementation blueprint for **Expansion Phase 2** (`app/modules/links/` plus extensions to `records`, `books`, `push`, and `frontend/`). See [Expansion Phase 2](roadmap.md#expansion-phase-2--connected-personal-vault-cross-linking-records--books) and [Planned Target Architecture](architecture.md#7-planned-target-architecture-expansion-phases-15).

Goal: Turn isolated Smruthi modules (`Journal`, `Records`, `Books`, `Tasks`, `Trips`) into a connected personal knowledge & memory vault with proactive renewal and lending nudges.

---

## 1. Module Structure & Boundaries

- **New Backend Module (`app/modules/links/`):**
  - `__init__.py` — Public contract (`router`, `init_schema`, `LinksService` protocol).
  - `models.py` / `schemas.py` — `EntityRef(entity_type, entity_id)` and `EntityLink` DTOs.
  - `interfaces.py` — `LinksRepository` and `EntitySummaryResolver` protocol (resolves display titles/subtitles via each owning module without circular imports).
  - `repository.py` — SQLite persistence for `entity_links`.
  - `service.py` — Validates link creation (deduplicates symmetric/duplicate links, cleans up dangling links on permanent delete, preserves links across Journal Trash/Restore).
  - `router.py` — `/api/links/*` protected by `auth.require_owner`.
- **Existing Backend Extensions:**
  - `app/modules/records/` — Add `record_events` chronological log table (Maintenance service visits, Health visits/labs, People catch-ups & gifts, Place dish notes) + lightweight `Recipes`, `How-To`, and `Decisions` templates.
  - `app/modules/books/` — Add server-side cached `OpenLibraryClient` (`isbn_lookup.py` behind a `Protocol` with timeouts/retries) and `POST /api/books/notes/{id}/promote` (promote highlight to Journal or Task).
  - `app/modules/push/` — Extend background reminder dispatcher to query `records` expiry dates (`30d` / `7d` / `1d` windows) and `records`/`books` overdue lent items (`>= 30d`).

---

## 2. SQLite Schema (`data/smruthi_core.db`)

### `entity_links` (owned by `app/modules/links/`)
| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT PK` | Client UUID |
| `source_type` | `TEXT NOT NULL` | `journal` \| `record` \| `book` \| `task` \| `trip` \| `trip_stop` |
| `source_id` | `TEXT NOT NULL` | Owning entity UUID |
| `target_type` | `TEXT NOT NULL` | Same enum |
| `target_id` | `TEXT NOT NULL` | Target entity UUID |
| `relation_type` | `TEXT NOT NULL` | `mentions` \| `attached_doc` \| `related` \| `booked_for` \| `inspired_by` |
| `created_at` | `TEXT NOT NULL` | UTC ISO timestamp |

*Unique index on `(source_type, source_id, target_type, target_id, relation_type)` + secondary index on `(target_type, target_id)` for fast backlink lookups.*

### `record_events` (owned by `app/modules/records/`)
| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT PK` | Client UUID |
| `record_id` | `TEXT NOT NULL FK` | References `records(id) ON DELETE CASCADE` |
| `event_type` | `TEXT NOT NULL` | `service` \| `doctor_visit` \| `lab_result` \| `catch_up` \| `gift` \| `dish_note` \| `note` |
| `event_date` | `TEXT NOT NULL` | Local ISO date (`YYYY-MM-DD`) |
| `title` | `TEXT NOT NULL` | Summary (e.g., `"30,000 km service"`, `"Filter coffee + masala dosa"`) |
| `notes` | `TEXT NOT NULL` | Details |
| `attributes_json` | `TEXT NOT NULL` | Typed extras (`odometer_km`, `doctor_name`, `gift_direction`, `verdict`, `external_ref`) |
| `created_at`, `updated_at` | `TEXT NOT NULL` | UTC ISO timestamps |

*(Photos/bills attach directly via existing `media_attachments` with `entity_type="record_event"`.)*

### `push_dispatch_log` (owned by `app/modules/push/`)
| Column | Type | Notes |
|---|---|---|
| `dispatch_key` | `TEXT PK` | Deterministic key, e.g. `record_expiry:<record_id>:<expiry_date>:30d` or `lent_overdue:<type>:<id>:<lent_date>` |
| `sent_at` | `TEXT NOT NULL` | Prevents duplicate push notifications across restarts |

---

## 3. REST API Contract

| Method & Path | Purpose |
|---|---|
| `GET /api/links?entity_type=...&entity_id=...` | Return outbound links + inbound backlinks with resolved titles |
| `POST /api/links` / `DELETE /api/links/{id}` | Create or remove a cross-entity link |
| `GET /api/records/{id}/events` / `POST ...` / `DELETE ...` | Chronological history log for Maintenance, Health, People, Places |
| `GET /api/records/lending` | Unified lending list combining lent `Items` and lent `Books` + overdue status (`>= 30d`) |
| `GET /api/records/storage-qr?location=...` | Return printable QR payload / deep link (`/?tab=records&storage=<encoded>`) |
| `GET /api/books/isbn/{isbn}` | Cached server-side Open Library lookup (title, author, pages, cover URL) |
| `POST /api/books/notes/{note_id}/promote` | Create a linked Journal entry or Task from a saved highlight |

---

## 4. Client UX, Hardware & Edge Security

- **Obsidian-Style `[[Wiki-Links]]`, Backlinks & Topic Rollups:**
  - Typing `[[` in any Journal note, Task description, Trip note, or Record opens a fast autocomplete across Notes, Tasks, Records, Books, and Trips.
  - On save, the backend parses `[[...]]` references and automatically reconciles `entity_links` (manual links and `[[wiki-links]]` share the same table).
  - Every entity detail view displays a **Backlinks** section (*"Linked from N items"*) with 1-line context snippets, and clicking any `#nested/tag` surfaces an automatic Map-of-Content (MOC) view grouping related Notes, Tasks, Trips, Records, and Books.
- **PWA ISBN & QR Scanning:** Use browser `BarcodeDetector` API where available (Android Chrome) with clean fallback to manual ISBN entry or lightweight JS decoder; QR labels open directly to the filtered Records view for that storage box.
- **People Catch-Up Nudges:** `Records → People` derives `last_met_date` from the latest `catch_up` `record_event` or linked Journal entry and surfaces a calm *"Haven't caught up in 60+ days"* chip.
- **OCI Caddy Allowlist:** Add `/api/links*` to `deploy/oci/Smruthi.Caddyfile` and `tests/test_caddy_routes.py`.

---

## 5. Verification Checklist

- **API tests (`tests/test_links_api.py`, `tests/test_records_api.py`, `tests/test_books_api.py`, `tests/test_push_api.py`):** Bidirectional link queries, Journal Trash link preservation, `record_events` CRUD + media attachment, unified lending list, idempotent `30d`/`7d`/`1d` expiry push dispatch, and mocked Open Library ISBN lookup + timeout handling.
- **Edge & doc tests:** `tests/test_caddy_routes.py` and `tests/test_documentation.py`.
- **Manual PWA acceptance:** See [Expansion Phase 2 exit check](roadmap.md#expansion-phase-2--connected-personal-vault-cross-linking-records--books).
