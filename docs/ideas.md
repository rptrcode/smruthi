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
| Records & Vault | Medium | Graduated → Planned | Unified **Records** (Personal Memory Vault) | Single `app/modules/records/` engine with typed templates reusing `/api/media`, tags, search, and `/api/tasks` reminders. Templates: **Item & Home Inventory** (category, brand/model, serial, storage location, lent-to, warranty/service dates), **Documents & IDs** (doc number, issue/expiry, folder location, scans, renewal reminders), **Vehicle & Home Maintenance** (odometer, service history, bill photo, next service due, trusted contacts), **Health & Medical** (visits, prescriptions/lab scans, eyeglass power, vaccinations, checkup reminders), **People, Birthdays & Gifts** (birthdays/anniversaries, gift ideas & history, preferences), **Places & Experiences** (visited vs. wishlist, city/pin, rating, notes, photos), and **Books & Reading** (owned/wishlist/reading/finished, format, rating, lent-to, cover/page photos). Keep purchase spend in Nidhi. |
| Journal and media | Hard | Not planned | Quick capture inbox and media sharing | Accept Android shared text, photos, voice memos, or documents and hold drafts in one review inbox. |
| Calendar and reminders | Hard | Not planned | Two-way calendar sync | Evaluate after the prefilled Add to Calendar action is usable. |
| Tasks and routines | Medium | Not planned | Habit charts and home-screen widgets | Add streak charts and Android home-screen check-in widgets after core 7-day habit check-ins are stable. |

---

## Short-term candidate follow-ons

| Idea | Where it fits | First usable scope |
|---|---|---|
| Remind me later | Tasks | Snooze a reminder until tomorrow, next week, or a chosen date. Keep the task open and replace the scheduled reminder. |
| Weekly check-in | Home / Overview | Once Journal, Tasks, and Habits have useful data, show upcoming tasks, habits checked in this week, and recent drafts. Open each item in its existing view. |

---

## Long-term candidate follow-ons

| Idea | Where it fits | First usable scope |
|---|---|---|
| Link related records | Journal + Tasks | Connect related records, such as a note, item photo, warranty reminder, and follow-up task. Build on the note-to-task link and attachment support. |
| Home-screen shortcuts | Android → Journal or Tasks | Once the core flows are stable, add shortcuts to **New note**, **Add task**, and **Check in to a habit**. |

---

## Decisions to confirm during implementation

- **Port & deployment:** Pick a dedicated desktop loopback port and OCI subdomain (e.g., `smruthi.<domain>`) separate from `nidhi-wealth` (`9169`).
- **Uptime & offline capture:** Decide whether the desktop stays on reliably or moves to an always-on local host. When the local host is unavailable, Android should queue pending notes, photos, and voice recordings until reconnection.
- **Backup & media retention:** Set an automatic backup schedule, retention window, and restore verification cadence that covers both SQLite and photo/audio attachments.
- **Voice transcription:** Test local transcription on representative audio, including Kannada, English, and mixed-language notes. Measure processing time on the desktop before choosing a model.
- **Colab:** Set a default expiry and choose the fields that can leave the desktop for each processing task. Keep personal credentials and unredacted private notes out of notebook inputs.
