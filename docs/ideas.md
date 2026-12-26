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
| Cross-app UX | Medium | Not planned | Universal Search (`Ctrl+K` / unified mobile search) | Search across Journal, Records, Books & Book Notes, Tasks, and Habits from one bar with grouped instant results. |
| Records & reminders | Medium | Not planned | Auto-reminders from Records (`expiry_or_next_date`) | Automatically schedule Android notifications 30 / 7 / 1 day before Document renewals, Warranties, Maintenance due dates, and Birthdays—without manually creating a task for each. |
| Records & Books | Easy | Not planned | Overdue lent-item & lent-book nudges | Surface a gentle reminder when a Book or Item record has been marked `lent` for more than 30 days. |
| Cross-entity links | Medium | Not planned | Cross-entity linking (Journal ↔ Records ↔ Books) | Link Journal entries to People, Places, Items, or Books so tapping a Person or Book shows all related journal notes. |
| Books and reading | Medium | Not planned | ISBN barcode scan & metadata autofill | Scan a book's ISBN barcode on Android to auto-fill title, author, page count, and cover photo (e.g., via Open Library API). |
| Books and reading | Easy | Not planned | Annual reading goal & Year-in-Books digest | Set a yearly reading target (e.g., 24 books/year) with a visual finished-books shelf and saved highlights summary. |
| Books and reading | Easy | Not planned | Book highlights → Journal / Task promotion | Promote a saved quote or book note into a Journal reflection or an actionable Task in one tap. |
| Records & Vault | Easy | Not planned | Android template-specific attributes for Records | Expose the desktop web's template-specific fields (`serial_number`, `odometer_km`, `lent_to`, `gift_ideas`, `prescription`) in Android's Record form and detail sheet. |
| Journal | Easy | Not planned | "On This Day" memory throwback | Surface past Journal entries and photos from the same month/day in earlier years. |
| Records & backup | Medium | Not planned | Emergency / Vault export (PDF / Markdown) | Export Documents, Health summary, and key Contacts into a clean printable/offline Markdown or PDF sheet. |
| Ecosystem (Nidhi) | Easy | Not planned | Nidhi ↔ Smruthi lightweight link | Optional reference ID or deep link from an Item, Book, or Maintenance record in Smruthi to the purchase/service transaction in Nidhi (keeping all money data in Nidhi). |
| Journal and media | Hard | Not planned | Quick capture inbox and media sharing | Accept Android shared text, photos, voice memos, or documents and hold drafts in one review inbox. |
| Calendar and reminders | Hard | Not planned | Two-way calendar sync | Evaluate after using the prefilled Add to Calendar action. |
| Tasks and routines | Medium | Not planned | Habit charts and home-screen widgets | Add streak charts and Android home-screen check-in widgets after core 7-day habit check-ins are stable. |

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
