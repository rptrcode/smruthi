# Trips & Multi-Route Planner Module Design

Design and implementation blueprint for `app/modules/trips/` and `frontend/src/features/trips/` (scheduled in [Expansion Phase 3](roadmap.md#expansion-phase-3--trips-maps--visual-memories) and [Planned Target Architecture](architecture.md#7-planned-target-architecture-expansion-phases-15)).

Smruthi keeps trips focused on **planning, comparing multiple route options (`Route 1`, `Route 2`, …), following your stop checklist, and capturing memories/photos**—while handing off live turn-by-turn GPS navigation to external map apps (`geo:` / Google Maps / Organic Maps).

---

## 1. Module Structure & Boundaries

Follows Smruthi’s standard vertical-slice modular monolith layout:

- **Backend (`app/modules/trips/`):**
  - `__init__.py` — Public module entry point (`router`, `init_schema`, public read/link protocols).
  - `models.py` — Domain dataclasses (`Trip`, `TripRoute`, `TripStop`, `RouteSummary`).
  - `schemas.py` — Pydantic request/response contracts (accepting client-generated UUIDs for offline PWA idempotency).
  - `interfaces.py` — `TripsRepository` protocol and pluggable `RoutingProvider` protocol (`osrm` / `openrouteservice` / `straight_line`).
  - `repository.py` — SQLite schema initialization and CRUD for `trips`, `trip_routes`, `trip_stops`, and `route_cache`.
  - `routing.py` — Concrete `RoutingProvider` implementations with explicit timeouts, bounded retries, 24h `route_cache` lookup, and offline straight-line fallback.
  - `gpx.py` — Pure-Python GPX/KML parser and exporter for lightweight track import/export.
  - `service.py` — Pure business rules (trip lifecycle, route cloning, stop reordering, route recomputation, GPX import/export, stop photo auto-matching). No FastAPI or direct DB imports.
  - `router.py` — Thin HTTP layer under `/api/trips/*` protected by `auth.require_owner`.
  - `dependencies.py` — FastAPI `Depends()` wiring.
- **Frontend (`frontend/src/features/trips/`):**
  - `tripsApi.ts` — Typed `apiClient.ts` wrappers + Dexie `IndexedDB` cache/outbox integration.
  - `TripsView.tsx` — Mobile-first Trip list, Route comparison map (bundled Leaflet OSM), Day-by-Day itinerary cards, stop check-off, and photo tagging sheet.
  - `TripMapOverlay.tsx` — Multi-route color-coded polylines, numbered stop pins, external nav handoff, and optional *"Been Here / Nearby"* context layer (past Journal entries, saved Places, People).

---

## 2. SQLite Persistence Schema (`data/smruthi_core.db`)

All primary keys are client-generated UUID strings (`TEXT PRIMARY KEY`) to match Smruthi’s offline-first PWA sync contracts.

### `trips`
| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT PK` | Client UUID |
| `title` | `TEXT NOT NULL` | e.g., `"Coorg Weekend"` |
| `status` | `TEXT NOT NULL` | `planning` \| `active` \| `completed` \| `archived` |
| `start_date`, `end_date` | `TEXT NULL` | Local ISO dates (`YYYY-MM-DD`) |
| `selected_route_id` | `TEXT NULL` | Chosen `trip_routes.id` to follow |
| `task_project_id` | `TEXT NULL` | Optional linked `Tasks` project (packing/prep checklist) |
| `external_ref` | `TEXT NULL` | Optional **Nidhi** trip tag/reference (no finance data in Smruthi) |
| `notes`, `tags_json` | `TEXT NOT NULL` | Notes and JSON tag array |
| `created_at`, `updated_at` | `TEXT NOT NULL` | UTC ISO timestamps |

### `trip_routes` (`Route 1`, `Route 2`, …)
| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT PK` | Client UUID |
| `trip_id` | `TEXT NOT NULL FK` | References `trips(id) ON DELETE CASCADE` |
| `name` | `TEXT NOT NULL` | e.g., `"Route 1 — Scenic"`, `"Route 2 — Fastest"` |
| `color` | `TEXT NOT NULL` | Hex color for Leaflet polyline (`#2563eb`, `#16a34a`, `#d97706`, …) |
| `travel_mode` | `TEXT NOT NULL` | `driving` \| `walking` \| `cycling` \| `mixed` |
| `sort_order` | `INTEGER NOT NULL` | Display order |
| `total_distance_m` | `INTEGER NULL` | Cached total distance in meters |
| `total_duration_s` | `INTEGER NULL` | Cached estimated duration in seconds |
| `geometry_polyline` | `TEXT NULL` | Compact OSRM/Google Encoded Polyline string (~1–5 KB per 300 km route) |
| `routing_source` | `TEXT NOT NULL` | `osrm` \| `openrouteservice` \| `straight_line` \| `gpx_import` |
| `geometry_updated_at` | `TEXT NULL` | Timestamp of last routing computation |
| `notes`, `created_at`, `updated_at` | `TEXT NOT NULL` | Route rationale and timestamps |

### `trip_stops` (ordered places/waypoints per route)
| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT PK` | Client UUID |
| `route_id` | `TEXT NOT NULL FK` | References `trip_routes(id) ON DELETE CASCADE` |
| `day_number` | `INTEGER NOT NULL` | Day grouping (`1`, `2`, `3`, …) for Day-by-Day itinerary cards |
| `sort_order` | `INTEGER NOT NULL` | Order within the route/day (supports drag-to-reorder) |
| `title` | `TEXT NOT NULL` | Place/stop label |
| `stop_type` | `TEXT NOT NULL` | `destination` \| `food` \| `stay` \| `viewpoint` \| `fuel` \| `waypoint` |
| `lat`, `lon` | `REAL NOT NULL` | Coordinates for Leaflet marker & routing |
| `place_record_id` | `TEXT NULL` | Optional reference to `Records → Places` |
| `planned_arrival_time` | `TEXT NULL` | Optional `HH:MM` local label |
| `planned_stay_mins` | `INTEGER NULL` | Planned duration at stop |
| `leg_distance_m`, `leg_duration_s` | `INTEGER NULL` | Cached distance/time *from previous stop* |
| `status` | `TEXT NOT NULL` | `planned` \| `visited` \| `skipped` |
| `visited_at` | `TEXT NULL` | Timestamp when checked off |
| `notes` | `TEXT NOT NULL` | Tips, timings, parking, or on-the-go notes |

### `route_cache` (ephemeral server-side routing cache)
| Column | Type | Notes |
|---|---|---|
| `cache_key` | `TEXT PK` | SHA-256 of `(travel_mode, ordered_rounded_lat_lons)` |
| `geometry_polyline` | `TEXT NOT NULL` | Encoded polyline |
| `legs_json` | `TEXT NOT NULL` | Per-leg `{distance_m, duration_s}` array |
| `provider` | `TEXT NOT NULL` | `osrm` \| `openrouteservice` |
| `expires_at` | `TEXT NOT NULL` | 24h TTL |

---

## 3. REST API Contract (`/api/trips/*`)

| Method & Path | Purpose |
|---|---|
| `GET /api/trips` | List trips (with status filter, route count, stop count, selected route summary) |
| `POST /api/trips` | Create a trip (accepts client UUID; optionally spawns a default `Route 1`) |
| `GET /api/trips/{trip_id}` | Full trip detail with all `routes` and ordered `stops` |
| `PATCH /api/trips/{trip_id}` / `DELETE /api/trips/{trip_id}` | Update metadata/selected route or delete trip |
| `POST /api/trips/{trip_id}/routes` | Add a new candidate route (`Route 2`, `Rain Backup`, …) |
| `POST /api/trips/{trip_id}/routes/{route_id}/clone` | Clone a route and all its stops with fresh UUIDs for side-by-side comparison |
| `PATCH /api/trips/{trip_id}/routes/{route_id}` / `DELETE ...` | Rename, recolor, change travel mode, or delete a route |
| `POST /api/trips/{trip_id}/routes/{route_id}/recalculate` | Recompute road-snapped polyline & leg metrics via `RoutingProvider` |
| `POST /api/trips/{trip_id}/routes/{route_id}/stops` | Add a stop (from map tap, Nominatim search, or `Records → Places`) |
| `PATCH /api/trips/stops/{stop_id}` / `DELETE ...` | Update stop details, check off `planned → visited/skipped`, or remove stop |
| `PUT /api/trips/{trip_id}/routes/{route_id}/stops/reorder` | Bulk update `day_number` and `sort_order` |
| `GET /api/trips/{trip_id}/routes/{route_id}/export.gpx` | Download route as `.gpx` (or `.kml`) |
| `POST /api/trips/{trip_id}/routes/import-gpx` | Import a `.gpx` track as a route option |

---

## 4. Cross-Module Integration & Media

- **Photos from the map (`app/modules/media/`):**
  - Reuse `POST /api/media/upload` with `entity_type = "trip_stop"` (or `"trip"`) and `entity_id = <stop_id>`.
  - Extend `media_attachments` with optional `lat`, `lon`, and `location_source` (`exif` \| `manual` \| `trip_stop`) so untagged photos can be stamped from the map without mutating original image bytes.
  - Existing Journal photos with EXIF GPS can be auto-suggested or linked to nearby stops via `app/modules/links/` (`entity_links`) without duplicating image files.
- **Places Wishlist (`app/modules/records/`):**
  - Add `lat`, `lon` columns to `records` for `Places` so saved places render on the map and can be inserted as a `trip_stop` with `place_record_id` set.
- **Booking Documents & Journal Notes (`app/modules/links/`):**
  - Link hotel vouchers, permits, or tickets in `Records → Documents` and trip reflections in `Journal` to any `trip` or `trip_stop` via `entity_links`.

---

## 5. Configuration, Offline Sync & Edge Security

- **Server config (`config.yaml` / `config.example.yaml`):**
  ```yaml
  routing:
    provider: "osrm" # "osrm" | "openrouteservice" | "straight_line"
    base_url: "https://router.project-osrm.org"
    api_key: "" # Optional; required only for OpenRouteService
    timeout_seconds: 8
    cache_ttl_hours: 24
  ```
- **Offline PWA (`Dexie.js` `IndexedDB`):**
  - Cache full trip payloads (including `geometry_polyline` and per-leg metrics) in `apiCache` so comparing routes, checking off stops, reading notes, and queueing stop photos work in airplane mode.
  - When adding/reordering stops offline, render a dashed straight-line preview immediately and trigger `/recalculate` automatically once connectivity returns.
- **External navigation handoff:**
  - Every stop card offers a 1-tap **Navigate** link (`geo:<lat>,<lon>?q=<lat>,<lon>(<title>)` / Google Maps URL) rather than running turn-by-turn GPS inside the PWA.
- **OCI Caddy allowlist:**
  - Add `/api/trips/*` to `deploy/oci/Smruthi.Caddyfile` and verify coverage in `tests/test_caddy_routes.py`.

---

## 6. Implementation & Verification Checklist

- **Unit & API tests (`tests/test_trips_api.py`):**
  - Trip/route/stop CRUD, client-UUID offline idempotency, route cloning (`Route 1 → Route 2`), stop reordering, `visited`/`skipped` check-off, mocked `RoutingProvider` + 24h cache hit + offline `straight_line` fallback, GPX export/import round-trip, and `trip_stop` photo upload/tagging.
- **Edge & doc tests:** `tests/test_caddy_routes.py` and `tests/test_documentation.py`.
- **Manual PWA acceptance:** See [Expansion Phase 3 exit check](roadmap.md#expansion-phase-3--trips-maps--visual-memories).
