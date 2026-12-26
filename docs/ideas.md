# ಸ್ಮೃತಿ (Smruthi) Ideas & Parking Lot

Uncommitted feature ideas, `Not planned` candidates, and open implementation decisions live here so the [Project Roadmap](roadmap.md) and [Feature Catalog](features.md) stay focused on active and committed work.

## How ideas graduate

1. **Capture** new ideas or open questions here without cluttering the roadmap.
2. **Commit** when ready to build: move the item to [docs/features.md](features.md) as `Planned` and slot it into a phase in [docs/roadmap.md](roadmap.md).
3. **Ship:** mark it `Done` in both `features.md` and `roadmap.md`, and update [README.md](../README.md) if setup or public endpoints changed.

---

## Uncommitted / Not-planned backlog candidates

| Feature area | Difficulty | Status | Idea | Notes |
|---|---|---|---|---|
| Cross-app UX | Medium | Graduated → Done | Universal Search (`Ctrl+K` / unified mobile search) | Shipped in Phase 5.7 (`app/modules/search/`): `GET /api/search`, Desktop Web `Ctrl+K` modal, and 1-tap Android Universal Search sheet. |
| Records & reminders | Medium | Not planned | Auto-reminders from Records (`expiry_or_next_date`) | Automatically schedule Android notifications 30 / 7 / 1 day before Document renewals, Warranties, Maintenance due dates, and Birthdays—without manually creating a task for each. |
| Records & Books | Easy | Not planned | Overdue lent-item & lent-book nudges | Surface a gentle reminder when a Book or Item record has been marked `lent` for more than 30 days. |
| Cross-entity links | Medium | Not planned | Cross-entity linking (Journal ↔ Records ↔ Books) | Link Journal entries to People, Places, Items, or Books so tapping a Person or Book shows all related journal notes. |
| Books and reading | Medium | Not planned | ISBN barcode scan & metadata autofill | Scan a book's ISBN barcode on Android to auto-fill title, author, page count, and cover photo (e.g., via Open Library API). |
| Books and reading | Easy | Not planned | Annual reading goal & Year-in-Books digest | Set a yearly reading target (e.g., 24 books/year) with a visual finished-books shelf and saved highlights summary. |
| Books and reading | Easy | Not planned | Book highlights → Journal / Task promotion | Promote a saved quote or book note into a Journal reflection or an actionable Task in one tap. |
| Records & Vault | Easy | Not planned | Android template-specific attributes for Records | Expose the desktop web's template-specific fields (`serial_number`, `odometer_km`, `lent_to`, `gift_ideas`, `prescription`) in Android's Record form and detail sheet. |
| Journal | Easy | Not planned | "On This Day" memory throwback | Surface past Journal entries and photos from the same month/day in earlier years. |
| Journal and media | Medium | Not planned | Trip & Event Stories (auto-grouped) | Automatically cluster consecutive journal entries and geotagged photos taken outside your home city into a single Trip timeline with a map route and photo strip. |
| Journal and media | Easy | Not planned | Mood, energy & weather stamp | 1-tap mood/energy pill + optional auto-captured weather when creating a Journal entry, filterable and correlated with Habits. |
| Journal and media | Easy | Not planned | Daily reflection templates & prompts | One-tap Journal starter templates (`Morning Intention`, `Evening Gratitude`, `Trip Log`, `Meeting / Idea Dump`, `Weekly Review`) to eliminate blank-page friction. |
| Journal and media | Hard | Not planned | Smart photo OCR for Records & Books | Snap a photo of a warranty card, ID/passport, medical prescription, or book cover/page to extract draft fields (local OCR or Phase 6 Colab draft). |
| Journal and media | Medium | Not planned | Voice-to-structured capture | Extend voice-note promotion beyond basic Journal/Task so dictated notes can create a Project Idea outline or a Book Note/Quote directly. |
| Books and reading | Easy | Not planned | Quote of the Day / Flashback widget | Surface a random saved highlight from `book_notes` or favorite Journal quotes on the overview screen so past reading stays top of mind. |
| Home & Overview | Medium | Not planned | Daily Overview / "Today" Dashboard | Single compact landing view combining Today's Tasks, Habits left today, Currently Reading book (+10p), Records expiring soon, and "On This Day" memory. |
| Tasks and routines | Easy | Not planned | Inline `+ Subtask`, reorder & scrollable Task Detail | Add subtasks directly inside expanded task cards on Android/Web, make Android `TaskDetailSheetContent` scrollable, and support drag-to-reorder subtasks. |
| Records & Books | Easy | Not planned | Unified Lending Tracker view | One view showing everything currently lent out across both **Items (Records)** and **Books** (borrower, date lent, 1-tap "Returned"). |
| Records & backup | Medium | Not planned | Emergency / Vault export (PDF / Markdown) | Export Documents, Health summary, and key Contacts into a clean printable/offline Markdown or PDF sheet. |
| Ecosystem (Nidhi) | Easy | Not planned | Nidhi ↔ Smruthi lightweight link | Optional reference ID or deep link from an Item, Book, or Maintenance record in Smruthi to the purchase/service transaction in Nidhi (keeping all money data in Nidhi). |
| Journal and media | Hard | Not planned | Quick capture inbox and media sharing | Accept Android shared text, photos, voice memos, or documents and hold drafts in one review inbox. |
| Calendar and reminders | Hard | Not planned | Two-way calendar sync | Evaluate after using the prefilled Add to Calendar action. |
| Tasks and routines | Medium | Not planned | Habit charts and home-screen widgets | Add streak charts and Android home-screen check-in widgets after core 7-day habit check-ins are stable. |
| Journal and media | Easy | Not planned | Markdown formatting, checklists & `#tag` autocomplete | Support bold, bullet lists, inline checkboxes, and `#tag` autocomplete inside Journal entries across Desktop Web and Android. |
| Journal and media | Medium | Not planned | Private / biometric-locked Journal book | Lock a specific journal book (e.g., `Private`) behind an extra biometric/PIN prompt separate from main app unlock. |
| Journal and media | Medium | Not planned | Monthly & Yearly "Life Digest" export | Auto-generate a printable/offline Markdown or PDF summary of a month/year: top photos, cities visited, books finished, habit completion rates, and completed projects. |
| Journal and media | Medium | Not planned | Audio-synced Journal entries | Attach a voice recording directly inside a Journal entry with an inline audio player and editable transcript. |
| Tasks and routines | Easy | Not planned | Project Idea Board (Kanban by Stage) | View projects grouped by stage (**Idea → Active → Paused → Done**) with completion progress bars (`done/total` tasks + subtasks). |
| Tasks and routines | Easy | Not planned | Pomodoro / Focus timer linked to a Task | Simple focus timer on Desktop/Android attached to a task or reading session, logging time spent. |
| Tasks and routines | Easy | Not planned | Reusable checklist templates | Master checklist templates (e.g., *Weekend Roadtrip Packing*, *International Travel Prep*, *Monthly Reset*) that spawn a fresh task + subtasks in one tap. |
| Tasks and routines | Easy | Not planned | "Next Action" highlight per Project | Mark one task per Project as the Next Action so Today/All views stay focused on what unblocks each project idea. |
| Records & Vault | Easy | Not planned | People timeline ("Last Met / Spoke") | Track last catch-up date on People records with gentle "Haven't caught up in 60 days" nudges and linked Journal entries. |
| Records & Vault | Medium | Not planned | Multi-entry Maintenance history per asset | Keep a chronological service log (multiple dated service entries + bill photos) under one vehicle or appliance record, linking spend references to Nidhi. |
| Records & Vault | Medium | Not planned | QR / NFC storage box labels | Generate printable QR codes for storage boxes/folders (`location_or_storage`); scanning on Android lists every Item or Document stored inside. |
| Records & Vault | Easy | Not planned | Place dish sub-notes / Recipes template | Attach "What I ordered / Loved / Avoid" sub-notes and dish photos to Place records, or add a lightweight Recipes template. |
| Cross-app UX | Hard | Not planned | Local semantic search (embeddings) | Optional desktop-side local embeddings (e.g., `sentence-transformers` / `sqlite-vec`) so Universal Search finds concepts even when exact keywords differ. |
| Platform & sync | Hard | Not planned | Full offline-first Android sync queue | Extend `PendingCaptureStore` from photos/voice to Journal entries, Tasks, Habits, and Book updates for seamless journaling on flights/treks. |
| Cross-app UX | Medium | Not planned | Kannada + English transliterated search | Normalize and match phonetic/transliterated Kannada terms alongside Unicode Kannada in Universal Search (e.g., `kuvempu` ↔ `ಕುವೆಂಪು`). |

---

## Short-term candidate follow-ons

| Idea | Where it fits | First usable scope |
|---|---|---|
| Custom snooze / reschedule | Tasks | Extend notification-shade snooze (`1h` / `Tomorrow`) with in-app **Next week** and **Pick date** reschedule actions. |
| Weekly check-in | Home / Overview | Show upcoming tasks, habits checked in this week, active books reading progress, expiring records, and recent drafts in one digest; tap to open each in its existing view. |

---

## Long-term candidate follow-ons

| Idea | Where it fits | First usable scope |
|---|---|---|
| Home-screen shortcuts | Android → Journal / Records / Books / Tasks | Long-press app icon shortcuts to **New note**, **Add record**, **Log reading progress**, **Add task**, and **Check in to a habit**. |

---

## Open decisions to confirm during implementation

- **Uptime & offline capture:** Decide whether the desktop stays on reliably or moves to an always-on local host. Extend Android's offline pending queue beyond media/voice to notes, records, and book updates if needed.
- **Backup & media retention:** Set an automatic Google Drive backup schedule, retention window, and restore verification cadence covering both SQLite and `data/media/` attachments.
- **Voice transcription:** Benchmark local `faster-whisper` transcription on representative Kannada, English, and mixed-language voice notes on the desktop before locking in a default model.
- **Colab:** Set a default expiry and choose which redacted fields can leave the desktop for each processing task. Keep personal credentials and unredacted private notes out of notebook inputs.
