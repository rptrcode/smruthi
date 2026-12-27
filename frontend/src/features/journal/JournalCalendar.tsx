import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from "lucide-react";
import { AuthPhoto } from "../../components/AuthPhoto";
import type { Attachment, JournalEntry } from "../../types/api";

interface JournalCalendarProps {
  entries: JournalEntry[];
  photosByEntryId: Record<string, Attachment[]>;
  onOpenEntry: (entry: JournalEntry) => void;
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function JournalCalendar({ entries, photosByEntryId, onOpenEntry }: JournalCalendarProps) {
  const now = new Date();
  const todayIso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
  const [cursor, setCursor] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [chooserDate, setChooserDate] = useState<string | null>(null);

  const entriesByDate = useMemo(() => {
    const map: Record<string, JournalEntry[]> = {};
    for (const entry of entries) {
      if (!map[entry.entry_date]) map[entry.entry_date] = [];
      map[entry.entry_date].push(entry);
    }
    return map;
  }, [entries]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);

  const monthTitle = cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const chooserEntries = chooserDate ? entriesByDate[chooserDate] || [] : [];

  return (
    <div className="space-y-4">
      <div className="surface-card rounded-3xl p-4 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarIcon className="h-5 w-5 text-[var(--accent-primary)]" />
            <h2 className="text-lg font-bold tracking-tight">{monthTitle}</h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCursor(new Date(year, month - 1, 1))}
              aria-label="Previous month"
              className="rounded-xl border border-[var(--border-subtle)] p-2 hover:bg-[var(--bg-subtle)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCursor(new Date(now.getFullYear(), now.getMonth(), 1))}
              className="rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--bg-subtle)]"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setCursor(new Date(year, month + 1, 1))}
              aria-label="Next month"
              className="rounded-xl border border-[var(--border-subtle)] p-2 hover:bg-[var(--bg-subtle)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mb-2 grid grid-cols-7 gap-1.5 text-center text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((w) => (
            <div key={w} className="py-1">
              {w}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {cells.map((day, i) => {
            if (day === null) {
              return <div key={`empty-${i}`} className="aspect-square rounded-2xl bg-transparent" />;
            }
            const iso = toIsoDate(year, month, day);
            const dayEntries = entriesByDate[iso] || [];
            const isToday = iso === todayIso;
            const firstPhoto = dayEntries
              .flatMap((e) => photosByEntryId[e.id] || [])
              .find((p) => p.media_type === "PHOTO");

            return (
              <button
                key={iso}
                type="button"
                disabled={dayEntries.length === 0}
                onClick={() => {
                  if (dayEntries.length === 1) onOpenEntry(dayEntries[0]);
                  else if (dayEntries.length > 1) setChooserDate(iso);
                }}
                className={`group relative aspect-square overflow-hidden rounded-2xl border p-1.5 text-left transition ${
                  isToday
                    ? "border-[var(--accent-primary)] ring-2 ring-[var(--accent-soft)]"
                    : dayEntries.length > 0
                      ? "border-[var(--border-strong)] hover:border-[var(--accent-primary)]"
                      : "border-[var(--border-subtle)]/70 bg-[var(--bg-subtle)]/40 opacity-60"
                }`}
              >
                {firstPhoto && (
                  <AuthPhoto
                    src={`/api/media/${encodeURIComponent(firstPhoto.id)}/thumbnail?size=256`}
                    alt={dayEntries[0]?.title || iso}
                    className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                )}
                {firstPhoto && <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent" />}

                <div className="relative z-10 flex h-full flex-col justify-between">
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                      isToday
                        ? "btn-accent"
                        : firstPhoto
                          ? "bg-slate-950/60 text-white"
                          : "text-[var(--text-primary)]"
                    }`}
                  >
                    {day}
                  </span>

                  {dayEntries.length > 0 && (
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`line-clamp-1 hidden text-[10px] font-medium sm:block ${
                          firstPhoto ? "text-white" : "text-[var(--text-secondary)]"
                        }`}
                      >
                        {dayEntries[0].title || "Entry"}
                      </span>
                      {dayEntries.length > 1 && (
                        <span className="ml-auto rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                          {dayEntries.length}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Multi-entry date chooser */}
      {chooserDate && chooserEntries.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          onClick={() => setChooserDate(null)}
        >
          <div
            className="surface-card w-full max-w-md rounded-3xl p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold">Entries on {chooserDate}</h3>
            <div className="mt-3 space-y-2">
              {chooserEntries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    setChooserDate(null);
                    onOpenEntry(entry);
                  }}
                  className="flex w-full items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-3.5 py-3 text-left transition hover:border-[var(--accent-primary)]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{entry.title || "(Untitled)"}</div>
                    <div className="text-xs text-[var(--text-muted)]">{entry.time_label}</div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
