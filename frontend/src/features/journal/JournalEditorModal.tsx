import { FormEvent, useState } from "react";
import { Camera, Crosshair, ImagePlus, MapPin, Search, X } from "lucide-react";
import { apiGet, apiPost, apiPut, apiUpload } from "../../lib/apiClient";
import type { SharedDraft } from "../../lib/shareTarget";
import type { EntryLocation, JournalBook, JournalEntry } from "../../types/api";

interface JournalEditorModalProps {
  books: JournalBook[];
  defaultBookId: string;
  entry?: JournalEntry | null;
  sharedDraft?: SharedDraft | null;
  onClose: () => void;
  onSaved: (entry: JournalEntry) => void;
  showToast: (msg: string) => void;
}

function localTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function localNowTime(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function JournalEditorModal({
  books,
  defaultBookId,
  entry,
  sharedDraft,
  onClose,
  onSaved,
  showToast,
}: JournalEditorModalProps) {
  const isEdit = Boolean(entry);
  const sharedBody = [sharedDraft?.text, sharedDraft?.url].filter(Boolean).join("\n");
  const [journalId, setJournalId] = useState(entry?.journal_id || defaultBookId || "daily");
  const [title, setTitle] = useState(entry?.title || sharedDraft?.title || "");
  const [entryDate, setEntryDate] = useState(entry?.entry_date || localTodayIso());
  const [timeLabel, setTimeLabel] = useState(entry?.time_label || localNowTime());
  const [body, setBody] = useState(entry?.body || sharedBody);
  const [tagsInput, setTagsInput] = useState((entry?.tags || []).join(", "));
  const [location, setLocation] = useState<EntryLocation | null>(entry?.location || null);
  const [cityQuery, setCityQuery] = useState("");
  const [cityResults, setCityResults] = useState<EntryLocation[]>([]);
  const [searchingCity, setSearchingCity] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [cityError, setCityError] = useState("");
  const [files, setFiles] = useState<File[]>(sharedDraft?.files || []);
  const [saving, setSaving] = useState(false);

  function handleDetectLocation() {
    if (!navigator.geolocation) {
      setCityError("Browser geolocation is not supported on this device.");
      return;
    }
    setCityError("");
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        try {
          const resolved = await apiGet<EntryLocation>(
            `/api/journal/reverse-geocode?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`,
          );
          setLocation(resolved);
          showToast(`Location detected: ${resolved.place_name}`);
        } catch {
          setLocation({
            place_name: `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
            region: "",
            latitude: lat,
            longitude: lon,
          });
          showToast("Saved GPS coordinates (reverse-geocode unavailable)");
        } finally {
          setLocatingGps(false);
        }
      },
      (err) => {
        setCityError(err.message || "Could not detect current location.");
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function handleCitySearch() {
    const q = cityQuery.trim();
    if (q.length < 2) {
      setCityError("Enter at least 2 characters.");
      return;
    }
    setCityError("");
    setSearchingCity(true);
    try {
      const results = await apiGet<EntryLocation[]>(`/api/journal/cities?q=${encodeURIComponent(q)}`);
      setCityResults(results);
      if (results.length === 0) setCityError("No matching cities found.");
    } catch (err) {
      setCityError(err instanceof Error ? err.message : "City search failed");
    } finally {
      setSearchingCity(false);
    }
  }

  async function handleSubmit(ev: FormEvent) {
    ev.preventDefault();
    setSaving(true);
    const parsedTags = tagsInput
      .split(",")
      .map((t) => t.trim().replace(/^#/, ""))
      .filter(Boolean);

    try {
      const payload = {
        journal_id: journalId,
        title: title.trim(),
        body: body.trim(),
        entry_date: entryDate,
        time_label: timeLabel.trim() || localNowTime(),
        tags: parsedTags,
        location,
      };
      const saved = isEdit
        ? await apiPut<JournalEntry>(`/api/journal/entries/${encodeURIComponent(entry!.id)}`, payload)
        : await apiPost<JournalEntry>("/api/journal/entries", payload);

      for (const file of files) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("entity_type", "journal_entry");
        fd.append("entity_id", saved.id);
        await apiUpload("/api/media/upload", fd);
      }

      showToast(isEdit ? "Entry updated" : "Entry saved");
      onSaved(saved);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="surface-card flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
          <h2 className="text-lg font-bold">{isEdit ? "Edit Journal Entry" : "New Journal Entry"}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto px-6 py-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Book</span>
              <select
                value={journalId}
                onChange={(e) => setJournalId(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm outline-none"
              >
                {books.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Date</span>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                required
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Time</span>
              <input
                type="time"
                value={/^\d{2}:\d{2}$/.test(timeLabel) ? timeLabel : localNowTime()}
                onChange={(e) => setTimeLabel(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm outline-none"
              />
            </label>
          </div>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title your memory…"
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-3 text-base font-semibold outline-none focus:border-[var(--accent-primary)]"
          />

          <textarea
            rows={6}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write your thoughts, reflections, or story…"
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-3 text-sm leading-relaxed outline-none focus:border-[var(--accent-primary)]"
          />

          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="Tags (comma-separated, e.g., travel, family, idea)"
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm outline-none"
          />

          {/* City Location Selector */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <MapPin className="h-3.5 w-3.5 text-amber-500" />
                Location
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={locatingGps}
                  onClick={handleDetectLocation}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
                >
                  <Crosshair className="h-3 w-3" />
                  <span>{locatingGps ? "Locating…" : "Use Current"}</span>
                </button>
                {location && (
                  <button
                    type="button"
                    onClick={() => setLocation(null)}
                    className="text-xs font-medium text-red-500 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            {location && (
              <div className="mt-2 rounded-xl bg-amber-500/15 px-3 py-2 text-xs font-medium text-amber-700 dark:text-amber-300">
                Selected: {location.place_name}
                {location.region ? `, ${location.region}` : ""} ({location.latitude.toFixed(3)}, {location.longitude.toFixed(3)})
              </div>
            )}
            <div className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder="Search city (e.g., Bengaluru, Mysuru)…"
                className="flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm outline-none"
              />
              <button
                type="button"
                onClick={handleCitySearch}
                disabled={searchingCity}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold border border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
              >
                <Search className="h-3.5 w-3.5" />
                <span>{searchingCity ? "Searching…" : "Search"}</span>
              </button>
            </div>
            {cityError && <p className="mt-1.5 text-xs text-red-500">{cityError}</p>}
            {cityResults.length > 0 && (
              <div className="mt-2 max-h-36 space-y-1 overflow-y-auto">
                {cityResults.map((res, idx) => (
                  <button
                    key={`${res.place_name}-${idx}`}
                    type="button"
                    onClick={() => {
                      setLocation(res);
                      setCityResults([]);
                    }}
                    className="flex w-full items-center justify-between rounded-xl bg-[var(--bg-surface)] px-3 py-2 text-left text-xs hover:bg-[var(--accent-soft)]"
                  >
                    <span className="font-semibold">{res.place_name}</span>
                    <span className="text-[var(--text-muted)]">{res.region}</span>
                  </button>
                ))}
              </div>
            )}
            <p className="mt-2 text-[11px] text-[var(--text-muted)]">City search powered by OpenStreetMap Nominatim.</p>
          </div>

          {/* Photo Attach (Camera + Gallery) */}
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)]/40 px-4 py-3 text-xs font-semibold transition hover:border-[var(--accent-primary)]">
              <Camera className="h-4 w-4 text-amber-500" />
              <span>Take Photo (Camera)</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => setFiles((prev) => [...prev, ...Array.from(e.target.files || [])])}
                className="hidden"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)]/40 px-4 py-3 text-xs font-semibold transition hover:border-[var(--accent-primary)]">
              <ImagePlus className="h-4 w-4 text-[var(--accent-primary)]" />
              <span>{files.length > 0 ? `${files.length} photo(s) selected` : "Choose from Gallery"}</span>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => setFiles((prev) => [...prev, ...Array.from(e.target.files || [])])}
                className="hidden"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--border-strong)] px-4 py-2 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-accent rounded-xl px-5 py-2 text-sm font-semibold shadow-sm disabled:opacity-50"
            >
              {saving ? "Saving…" : isEdit ? "Save Changes" : "Create Entry"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
