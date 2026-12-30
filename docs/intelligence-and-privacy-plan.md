# Intelligence, Privacy & Ecosystem Polish Module Design

Design and implementation blueprint for **Expansion Phase 5** (`app/modules/inbox/` plus extensions to `auth`, `search`, `media`, `journal`, `records`, `books`, `trips`, and `frontend/`). See [Expansion Phase 5](roadmap.md#expansion-phase-5--intelligence-privacy--ecosystem-polish) and [Planned Target Architecture](architecture.md#7-planned-target-architecture-expansion-phases-15).

Goal: Add bilingual Kannada+English retrieval, opt-in local semantic search, stronger biometric/Passkey privacy controls, structured capture triage, and a clean bridge to **ನಿಧಿ (Nidhi)**.

---

## 1. Module Structure & Boundaries

- **New Backend Module (`app/modules/inbox/`):**
  - `__init__.py` — Exports `router`, `init_schema`.
  - `repository.py` / `service.py` / `router.py` — Staging queue (`/api/inbox/*`) holding shared Android text, photos, voice memos, or PDFs until triaged/promoted into `Journal`, `Records`, `Books`, `Tasks`, or `Trips`.
- **Auth & Privacy Extensions (`app/modules/auth/` & `app/modules/journal/`):**
  - Add WebAuthn/Passkey registration & assertion endpoints (`POST /api/auth/passkey/register/*`, `POST /api/auth/passkey/login/*`) using standard FIDO2/WebAuthn verification.
  - Add `is_locked` (`INTEGER NOT NULL DEFAULT 0`) on `journal_books`. Accessing or searching entries in a locked book requires a short-lived step-up unlock token (Passkey/biometric or PIN, e.g., 10-minute TTL) and omits locked entries from default Universal Search when locked.
- **Search & Local Intelligence Extensions (`app/modules/search/`):**
  - **Kannada ↔ English Transliterated Search (`transliterate.py`):** Normalize Romanized Kannada queries and Unicode Kannada tokens (`kuvempu` ↔ `ಕುವೆಂಪು`) at index/query time with zero external API calls.
  - **Opt-in Local Semantic Search (`semantic.py` behind a `Protocol`):** Optional `sqlite-vec` + local embedding model configured in `config.yaml` (`semantic_search.enabled: false` by default so low-RAM hosts pay zero cost). Merges lexical + vector hits via Reciprocal Rank Fusion (RRF).
- **Voice & OCR Drafts (`app/modules/media/` + Phase 6 Colab):**
  - Extend voice-note promotion beyond plain Journal/Task to structured targets (`project_outline`, `book_note`, `record`, `trip_stop`).
  - Plug local OCR or Phase 6 redacted Colab drafts into a reviewable draft banner (extracting warranty/ID/prescription/book fields or suggesting clean titles and `#tags` before user confirmation).
- **Ecosystem Bridge (Nidhi & Opt-in Calendar):**
  - Optional `external_ref` (`nidhi_tx_id` / `nidhi_tag`) column on `records`, `books`, and `trips`, plus a configurable `nidhi_base_url` in `config.yaml` for 1-tap deep linking (keeping 100% of money data in Nidhi).
  - Evaluate opt-in two-way calendar sync only after `.ics` export usage settles.

---

## 2. SQLite Schema (`data/smruthi_core.db`)

### `inbox_items` (owned by `app/modules/inbox/`)
| Column | Type | Notes |
|---|---|---|
| `id` | `TEXT PK` | Client UUID |
| `item_type` | `TEXT NOT NULL` | `text` \| `photo` \| `voice` \| `document` \| `link` |
| `title`, `body` | `TEXT NOT NULL` | Raw captured text or shared URL |
| `media_id` | `TEXT NULL` | Optional `media_attachments.id` or `voice_notes.id` |
| `status` | `TEXT NOT NULL` | `pending` \| `promoted` \| `dismissed` |
| `promoted_entity_type`, `promoted_entity_id` | `TEXT NULL` | Audit link to the created target entity |
| `created_at`, `updated_at` | `TEXT NOT NULL` | UTC ISO timestamps |

### `webauthn_credentials` (owned by `app/modules/auth/`)
| Column | Type | Notes |
|---|---|---|
| `credential_id` | `TEXT PK` | Base64url WebAuthn credential ID |
| `public_key` | `BLOB NOT NULL` | COSE public key |
| `sign_count` | `INTEGER NOT NULL` | Replay protection counter |
| `device_label` | `TEXT NOT NULL` | e.g., `"Pixel Chrome"`, `"Desktop Linux"` |
| `created_at`, `last_used_at` | `TEXT NOT NULL` | UTC ISO timestamps |

### Targeted Additions
- `journal_books.is_locked` (`INTEGER NOT NULL DEFAULT 0`)
- `records.external_ref`, `books.external_ref`, `trips.external_ref` (`TEXT NULL`)
- Optional `entity_embeddings` virtual table (`sqlite-vec`) created only when `semantic_search.enabled: true`.

---

## 3. REST API Contract

| Method & Path | Purpose |
|---|---|
| `GET /api/inbox` / `POST /api/inbox` | List pending captures or ingest a quick/shared capture |
| `POST /api/inbox/{id}/promote` / `DELETE /api/inbox/{id}` | Promote an inbox item into Journal/Record/Book/Task/Trip or dismiss |
| `POST /api/auth/passkey/register/options` & `.../verify` | Register a device Passkey for the owner |
| `POST /api/auth/passkey/login/options` & `.../verify` | Authenticate or perform step-up unlock for locked Journal books |
| `GET /api/search?q=...&mode=hybrid\|lexical` | Universal Search with Kannada↔English transliteration and optional semantic RRF |
| `POST /api/voice-notes/{id}/promote` | Extended promotion targets (`journal`, `task`, `project_outline`, `book_note`, `record`, `trip_stop`) |

---

## 4. Configuration & Edge Security

- **Server config (`config.yaml` / `config.example.yaml`):**
  ```yaml
  webauthn:
    rp_id: "smruthi.siritech.cc"
    rp_name: "Smruthi"
    origin: "https://smruthi.siritech.cc"
  semantic_search:
    enabled: false
    model: "BAAI/bge-small-en-v1.5"
  ecosystem:
    nidhi_base_url: "" # Optional deep-link base URL for Nidhi
  ```
- **Security Guardrails:**
  - Locked Journal book entries are excluded from `/api/search`, `/api/overview/today`, and `/api/exports/life-digest` unless the request carries a valid step-up unlock header.
  - WebAuthn challenges are single-use with a 2-minute TTL stored server-side.
- **OCI Caddy Allowlist:** Add `/api/inbox*` and `/api/auth/passkey/*` to `deploy/oci/Smruthi.Caddyfile` and `tests/test_caddy_routes.py`.

---

## 5. Verification Checklist

- **API tests (`tests/test_inbox_api.py`, `tests/test_auth_passkey.py`, `tests/test_search_api.py`):** Inbox triage & promotion lifecycle, locked Journal book redaction from search/overview until step-up unlock, Kannada↔English transliterated query matching, graceful fallback when `semantic_search.enabled: false`, and Nidhi `external_ref` round-trip.
- **Edge & doc tests:** `tests/test_caddy_routes.py` and `tests/test_documentation.py`.
- **Manual PWA acceptance:** See [Expansion Phase 5 exit check](roadmap.md#expansion-phase-5--intelligence-privacy--ecosystem-polish).
