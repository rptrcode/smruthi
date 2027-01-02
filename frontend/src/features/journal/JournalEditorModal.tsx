import { FormEvent, useState } from "react";
import { Camera, Crosshair, ImagePlus, MapPin, Search, X } from "lucide-react";
import { apiGet, apiPost, apiPut, apiUpload } from "../../lib/apiClient";
import { useI18n } from "../../lib/i18n";
import type { SharedDraft } from "../../lib/shareTarget";
import type { EntryLocation, JournalBook, JournalEntry, JournalTag, JournalTemplate } from "../../types/api";
import { journalEntryLocalDate, journalEntryLocalTime, localDateTimeToUtc } from "../../lib/journalTime";

interface JournalEditorModalProps {
  books: JournalBook[];
  defaultBookId: string;
  initialEntryDate?: string;
  entry?: JournalEntry | null;
  tagDefinitions: JournalTag[];
  templates?: JournalTemplate[];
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
  initialEntryDate,
  entry,
  tagDefinitions,
  templates = [],
  sharedDraft,
  onClose,
  onSaved,
  showToast,
}: JournalEditorModalProps) {
  const { t } = useI18n();
  const isEdit = Boolean(entry);
  const sharedBody = [sharedDraft?.text, sharedDraft?.url].filter(Boolean).join("\n");
  const [journalId, setJournalId] = useState(entry?.journal_id || defaultBookId || "daily");
  const [title, setTitle] = useState(entry?.title || sharedDraft?.title || "");
  const [entryDate, setEntryDate] = useState(entry ? journalEntryLocalDate(entry) : initialEntryDate || localTodayIso());
  const [timeLabel, setTimeLabel] = useState(entry ? journalEntryLocalTime(entry) : localNowTime());
  const [body, setBody] = useState(entry?.body || sharedBody);
  const [tagsInput, setTagsInput] = useState((entry?.tags || []).join(", "));
  const [trackerValues, setTrackerValues] = useState<Record<string, string>>(
    Object.fromEntries((entry?.tracker_values || []).map((value) => [value.tag_id, value.value])),
  );
  const [location, setLocation] = useState<EntryLocation | null>(entry?.location || null);
  const [cityQuery, setCityQuery] = useState("");
  const [cityResults, setCityResults] = useState<EntryLocation[]>([]);
  const [searchingCity, setSearchingCity] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [cityError, setCityError] = useState("");
  const [files, setFiles] = useState<File[]>(sharedDraft?.files || []);
  const [saving, setSaving] = useState(false);
  const trackers = tagDefinitions.filter((tag) => tag.kind === "tracker");

  function handleDetectLocation() {
    if (!navigator.geolocation) {
      setCityError(t("location_browser_unsupported"));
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
          showToast(t("location_detected").replace("{place}", resolved.place_name));
        } catch {
          setLocation({
            place_name: `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
            region: "",
            latitude: lat,
            longitude: lon,
          });
          showToast(t("location_saved_coordinates"));
        } finally {
          setLocatingGps(false);
        }
      },
      (err) => {
        setCityError(err.message || t("location_detect_failed"));
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function handleCitySearch() {
    const q = cityQuery.trim();
    if (q.length < 2) {
      setCityError(t("city_search_min_length"));
      return;
    }
    setCityError("");
    setSearchingCity(true);
    try {
      const results = await apiGet<EntryLocation[]>(`/api/journal/cities?q=${encodeURIComponent(q)}`);
      setCityResults(results);
      if (results.length === 0) setCityError(t("city_search_no_results"));
    } catch (err) {
      setCityError(err instanceof Error ? err.message : t("city_search_failed"));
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
      const timestampUnchanged = Boolean(
        entry?.entry_at_utc &&
          entryDate === journalEntryLocalDate(entry) &&
          timeLabel === journalEntryLocalTime(entry),
      );
      const entryAtUtc = entry?.entry_at_utc
        ? timestampUnchanged
          ? entry.entry_at_utc
          : localDateTimeToUtc(entryDate, timeLabel)
        : undefined;
      const payload = {
        journal_id: journalId,
        title: title.trim(),
        body: body.trim(),
        entry_date: entryDate,
        time_label: timeLabel.trim() || localNowTime(),
        ...(entryAtUtc ? { entry_at_utc: entryAtUtc } : {}),
        tags: parsedTags,
        tracker_values: trackers
          .map((tracker) => ({
            tag_id: tracker.id,
            value: (trackerValues[tracker.id] || "").trim(),
          }))
          .filter((tracker) => tracker.value !== ""),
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
      className="motion-backdrop fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="motion-sheet surface-card flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
          <h2 className="text-lg font-bold">{isEdit ? t("journal_edit_entry") : t("journal_new_entry")}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("global_close")}
            className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto px-6 py-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">{t("field_book")}</span>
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
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">{t("field_date")}</span>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                required
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">{t("field_time")}</span>
              <input
                type="time"
                value={/^\d{2}:\d{2}(?::\d{2})?$/.test(timeLabel) ? timeLabel : localNowTime()}
                onChange={(e) => setTimeLabel(e.target.value)}
                step={1}
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm outline-none"
              />
            </label>
          </div>

          {!isEdit && templates.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {t("journal_templates_label")}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      if (!title.trim() && tpl.title_prefix) setTitle(tpl.title_prefix);
                      setBody((prev) => (prev.trim() ? `${prev.trimEnd()}\n\n${tpl.body}` : tpl.body));
                      if (tpl.tags.length > 0) {
                        const existing = tagsInput
                          .split(",")
                          .map((s) => s.trim().replace(/^#/, ""))
                          .filter(Boolean);
                        const merged = Array.from(new Set([...existing, ...tpl.tags]));
                        setTagsInput(merged.join(", "));
                      }
                    }}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
                  >
                    {tpl.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("journal_title_placeholder")}
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-3 text-base font-semibold outline-none focus:border-[var(--accent-primary)]"
          />

          <textarea
            rows={6}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={t("journal_body_placeholder")}
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-3 text-sm leading-relaxed outline-none focus:border-[var(--accent-primary)]"
          />

          <div className="space-y-1.5">
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder={t("tags_placeholder")}
              list="journal-tag-suggestions"
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm outline-none"
            />
            {(() => {
              const parts = tagsInput.split(",");
              const activeToken = (parts[parts.length - 1] || "").trim().replace(/^#/, "").toLocaleLowerCase();
              const existingSet = new Set(
                parts
                  .slice(0, -1)
                  .map((s) => s.trim().replace(/^#/, "").toLocaleLowerCase())
                  .filter(Boolean),
              );
              const suggestions = tagDefinitions
                .filter((tag) => tag.kind === "tag")
                .filter((tag) => !existingSet.has(tag.name.toLocaleLowerCase()))
                .filter((tag) =>
                  activeToken ? tag.name.toLocaleLowerCase().includes(activeToken) : tagsInput.trim().endsWith("#"),
                )
                .slice(0, 8);
              if (suggestions.length === 0) return null;
              return (
                <div className="flex flex-wrap items-center gap-1.5" aria-label={t("journal_tag_suggestions_label")}>
                  {suggestions.map((tag) => (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => {
                        const prefix = parts
                          .slice(0, -1)
                          .map((s) => s.trim().replace(/^#/, ""))
                          .filter(Boolean);
                        setTagsInput(`${[...prefix, tag.name].join(", ")}, `);
                      }}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-1 text-xs font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
                    >
                      #{tag.name}
                    </button>
                  ))}
                </div>
              );
            })()}
          </div>
          <datalist id="journal-tag-suggestions">
            {tagDefinitions.filter((tag) => tag.kind === "tag").map((tag) => (
              <option key={tag.id} value={tag.name} />
            ))}
          </datalist>

          {trackers.length > 0 && (
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-4">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {t("journal_tracker_values")}
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {trackers.map((tracker) => (
                  <label key={tracker.id} className="block space-y-1">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">{tracker.name}</span>
                    <input
                      type="number"
                      step="any"
                      inputMode="decimal"
                      value={trackerValues[tracker.id] || ""}
                      onChange={(event) =>
                        setTrackerValues((current) => ({
                          ...current,
                          [tracker.id]: event.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm"
                    />
                  </label>
                ))}
              </div>
            </section>
          )}

          {/* City Location Selector */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <MapPin className="h-3.5 w-3.5 text-amber-500" />
                {t("field_location")}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={locatingGps}
                  onClick={handleDetectLocation}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
                >
                  <Crosshair className="h-3 w-3" />
                  <span>{locatingGps ? t("location_locating") : t("location_use_current")}</span>
                </button>
                {location && (
                  <button
                    type="button"
                    onClick={() => setLocation(null)}
                    className="text-xs font-medium text-red-500 hover:underline"
                  >
                    {t("global_clear")}
                  </button>
                )}
              </div>
            </div>
            {location && (
              <div className="mt-2 rounded-xl bg-amber-500/15 px-3 py-2 text-xs font-medium text-amber-700 dark:text-amber-300">
                {t("location_selected")}: {location.place_name}
                {location.region ? `, ${location.region}` : ""} ({location.latitude.toFixed(3)}, {location.longitude.toFixed(3)})
              </div>
            )}
            <div className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder={t("city_search_placeholder")}
                className="flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm outline-none"
              />
              <button
                type="button"
                onClick={handleCitySearch}
                disabled={searchingCity}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold border border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
              >
                <Search className="h-3.5 w-3.5" />
                <span>{searchingCity ? t("global_searching") : t("global_search")}</span>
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
            <p className="mt-2 text-[11px] text-[var(--text-muted)]">{t("location_search_credit")}</p>
          </div>

          {/* Photo Attach (Camera + Gallery) */}
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)]/40 px-4 py-3 text-xs font-semibold transition hover:border-[var(--accent-primary)]">
              <Camera className="h-4 w-4 text-amber-500" />
              <span>{t("photo_take_camera")}</span>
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
              <span>{files.length > 0 ? t("photo_count_selected").replace("{count}", String(files.length)) : t("photo_choose_gallery")}</span>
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
              {t("global_cancel")}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-accent rounded-xl px-5 py-2 text-sm font-semibold shadow-sm disabled:opacity-50"
            >
              {saving ? t("global_saving") : isEdit ? t("global_save_changes") : t("journal_create_entry")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
