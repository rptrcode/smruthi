# ಸ್ಮೃತಿ (Smruthi) Ideas & Parking Lot

Uncommitted feature ideas, `Not planned` candidates, and open implementation decisions live here so the [Project Roadmap](roadmap.md) and [Feature Catalog](features.md) stay focused on active and committed work.

## How ideas graduate

1. **Capture** new ideas or open questions here without cluttering the roadmap.
2. **Commit** when ready to build: move the item to [docs/features.md](features.md) as `Planned` and slot it into a phase in [docs/roadmap.md](roadmap.md).
3. **Ship:** mark the verified slice `Done` in [the feature catalog](features.md). Record phase acceptance in [the roadmap](roadmap.md) when its exit check passes. Update affected sources using the [documentation ownership table](../README.md#documentation-ownership).

---

## Uncommitted / Not-planned backlog candidates

All prior Smruthi-fit ideas (Daily Overview, Cross-Entity Vault, Trips & Multi-Route Planner, Reflection/Digests/Exports, and Intelligence/Privacy/Nidhi Bridge) have graduated into **[Expansion Phases 1–5](roadmap.md#post-pwa-expansion-roadmap-expansion-phases-15)** in [docs/roadmap.md](roadmap.md) and [docs/features.md](features.md), with target design specs in [docs/architecture.md](architecture.md#7-planned-target-architecture-expansion-phases-15).

| Feature area | Difficulty | Status | Idea | Notes |
|---|---|---|---|---|
| *(Parking lot empty)* | — | — | Capture new uncommitted Smruthi ideas here before promoting them to `roadmap.md` and `features.md`. | — |

> **Out-of-scope / separate-app ideas:** Ideas that fall outside Smruthi's single-owner personal journal and light-planning boundary (such as turn-by-turn GPS navigation, 24/7 passive location tracking, full photo DAM, fitness telemetry, collaborative group trips, live flight/fare tracking, and backcountry GIS) are tracked outside this repository in `/home/sptr/code/docs/separate-app-ideas.md`.

---

## Open decisions to confirm during implementation

- **Uptime & offline capture:** Decide whether the desktop stays on reliably or moves to an always-on local host.
- **Backup & media retention:** Set an automatic Google Drive backup schedule, retention window, and restore verification cadence covering both SQLite and `data/media/` attachments.
- **Voice transcription:** Benchmark local `faster-whisper` transcription on representative Kannada, English, and mixed-language voice notes on the desktop before locking in a default model.
- **Trips routing engine (Expansion Phase 3):** Choose default routing provider (`osrm` public demo vs. `openrouteservice` free API key vs. self-hosted regional OSRM) and cache TTL in `config.yaml`.
- **Local semantic search (Expansion Phase 5):** Confirm desktop RAM budget before enabling optional `sqlite-vec` / `sentence-transformers` indexing.
- **Colab:** Set a default expiry and choose which redacted fields can leave the desktop for each processing task. Keep personal credentials and unredacted private notes out of notebook inputs.
