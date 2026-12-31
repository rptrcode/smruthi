import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from "lucide-react";
import { AuthPhoto } from "../../components/AuthPhoto";
import { useI18n, type MessageKey } from "../../lib/i18n";
import { journalEntryLocalDate, journalEntryLocalTime } from "../../lib/journalTime";
import type { Attachment, JournalEntry } from "../../types/api";
import { parseIsoDate, setCalendarMonth, setCalendarYear, toIsoDate } from "./calendarDate";

interface JournalCalendarProps {
  entries: JournalEntry[];
  photosByEntryId: Record<string, Attachment[]>;
  onOpenEntry: (entry: JournalEntry) => void;
  onAddEntry: (date: string) => void;
}

type CalendarMode = "day" | "week" | "month" | "quarter" | "year";

const MODES: Array<{ id: CalendarMode; labelKey: MessageKey }> = [
  { id: "day", labelKey: "calendar_view_day" },
  { id: "week", labelKey: "calendar_view_week" },
  { id: "month", labelKey: "calendar_view_month" },
  { id: "quarter", labelKey: "calendar_view_quarter" },
  { id: "year", labelKey: "calendar_view_year" },
];

function startOfWeek(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - date.getDay());
}

export function JournalCalendar({ entries, photosByEntryId, onOpenEntry, onAddEntry }: JournalCalendarProps) {
  const { lang, t } = useI18n();
  const dateLocale = lang === "kn" ? "kn-IN" : "en-US";
  const weekdays = Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(dateLocale, { weekday: "short" }).format(new Date(2024, 0, 7 + index)),
  );
  const now = new Date();
  const todayIso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
  const [mode, setMode] = useState<CalendarMode>("year");
  const [anchorDate, setAnchorDate] = useState(() => new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  const [chooserDate, setChooserDate] = useState<string | null>(null);
  const focusTargetRef = useRef<HTMLElement | null>(null);

  const entriesByDate = useMemo(() => {
    const map: Record<string, JournalEntry[]> = {};
    for (const entry of entries) {
      const localDate = journalEntryLocalDate(entry);
      if (!map[localDate]) map[localDate] = [];
      map[localDate].push(entry);
    }
    return map;
  }, [entries]);

  const year = anchorDate.getFullYear();
  const month = anchorDate.getMonth();
  const anchorIso = toIsoDate(year, month, anchorDate.getDate());
  const quarter = Math.floor(month / 3);
  const chooserEntries = chooserDate ? entriesByDate[chooserDate] || [] : [];
  const dateTitle = anchorDate.toLocaleDateString(dateLocale, { month: "long", day: "numeric", year: "numeric" });
  const weekStart = startOfWeek(anchorDate);
  const weekEnd = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6);
  const weekTitle = `${weekStart.toLocaleDateString(dateLocale, { month: "short", day: "numeric" })} – ${weekEnd.toLocaleDateString(dateLocale, { month: "short", day: "numeric", year: "numeric" })}`;
  const quarterTitle = `Q${quarter + 1} ${year}`;
  const title = mode === "day" ? dateTitle : mode === "week" ? weekTitle : mode === "month" ? anchorDate.toLocaleDateString(dateLocale, { month: "long", year: "numeric" }) : mode === "quarter" ? quarterTitle : String(year);

  useEffect(() => {
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    focusTargetRef.current?.scrollIntoView({ behavior, block: "center", inline: "nearest" });
  }, [mode, anchorIso]);

  function chooseDate(iso: string) {
    const dayEntries = entriesByDate[iso] || [];
    setAnchorDate(parseIsoDate(iso));
    if (dayEntries.length === 1) onOpenEntry(dayEntries[0]);
    else if (dayEntries.length > 1) setChooserDate(iso);
    else onAddEntry(iso);
  }

  function moveRange(direction: number) {
    const date = anchorDate;
    if (mode === "day") setAnchorDate(new Date(date.getFullYear(), date.getMonth(), date.getDate() + direction));
    else if (mode === "week") setAnchorDate(new Date(date.getFullYear(), date.getMonth(), date.getDate() + direction * 7));
    else if (mode === "month") setAnchorDate(new Date(date.getFullYear(), date.getMonth() + direction, 1));
    else if (mode === "quarter") setAnchorDate(new Date(date.getFullYear(), date.getMonth() + direction * 3, 1));
    else setAnchorDate(new Date(date.getFullYear() + direction, date.getMonth(), 1));
  }

  function renderMonth(monthYear: number, monthIndex: number, compact: boolean) {
    const firstWeekday = new Date(monthYear, monthIndex, 1).getDay();
    const daysInMonth = new Date(monthYear, monthIndex + 1, 0).getDate();
    const cells: Array<number | null> = [
      ...Array.from({ length: firstWeekday }, () => null),
      ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
    ];
    return (
      <section key={`${monthYear}-${monthIndex}`} className="surface-card min-w-0 rounded-2xl p-3 sm:p-4">
        <h3 className={`mb-2 flex items-center gap-1.5 font-semibold ${compact ? "text-sm" : "text-base"}`}>
          {new Date(monthYear, monthIndex, 1).toLocaleDateString(dateLocale, { month: "long", year: compact ? undefined : "numeric" })}
          {compact && <span className="ml-1 text-[var(--text-muted)]">{monthYear}</span>}
          {monthYear === now.getFullYear() && monthIndex === now.getMonth() && <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[0.5625rem] font-bold text-[var(--accent-primary)]">{t("calendar_current_month")}</span>}
        </h3>
        <div className="mb-1 grid grid-cols-7 text-center text-[0.6875rem] font-semibold text-[var(--text-muted)]">
          {weekdays.map((weekday, index) => <span key={index}>{weekday[0]}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {cells.map((day, index) => {
            if (day === null) return <span key={`empty-${index}`} className="aspect-square" />;
            const iso = toIsoDate(monthYear, monthIndex, day);
            const dayEntries = entriesByDate[iso] || [];
            const isToday = iso === todayIso;
            const firstPhoto = dayEntries.flatMap((entry) => photosByEntryId[entry.id] || []).find((photo) => photo.media_type === "PHOTO");
            return (
              <button
                key={iso}
                ref={(element) => {
                  if (iso === anchorIso) focusTargetRef.current = element;
                }}
                type="button"
                aria-label={`${iso}${dayEntries.length ? `, ${dayEntries.length} ${t(dayEntries.length === 1 ? "calendar_entry" : "calendar_entries")}` : `, ${t("calendar_add_entry")}`}`}
                onClick={() => chooseDate(iso)}
                className={`group relative aspect-square min-w-0 overflow-hidden rounded-lg border text-center transition ${
                    isToday
                    ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] font-bold"
                    : dayEntries.length
                      ? "border-[var(--border-strong)] hover:border-[var(--accent-primary)]"
                      : "border-transparent hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
                } ${compact ? "text-[0.75rem]" : "text-xs sm:text-sm"}`}
              >
                {firstPhoto && (
                  <AuthPhoto
                    src={`/api/media/${encodeURIComponent(firstPhoto.id)}/thumbnail?size=256`}
                    alt={dayEntries[0]?.title || iso}
                    className={`absolute inset-0 h-full w-full object-cover ${compact ? "opacity-80" : ""}`}
                  />
                )}
                {firstPhoto && <span className={`absolute inset-0 ${compact ? "bg-slate-950/20" : "bg-slate-950/25"}`} />}
                <span className={`relative z-10 ${firstPhoto ? "text-white drop-shadow" : ""}`}>{day}</span>
                {dayEntries.length > 0 && compact && <span className="absolute bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-[var(--accent-primary)]" />}
                {dayEntries.length > 1 && !compact && <span className="absolute bottom-0 right-0.5 z-10 rounded-full bg-amber-500 px-1 text-[0.5625rem] font-bold text-slate-950">{dayEntries.length}</span>}
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  function renderDayList(iso: string) {
    const dayEntries = entriesByDate[iso] || [];
    return (
      <section
        key={iso}
        ref={(element) => {
          if (iso === anchorIso) focusTargetRef.current = element;
        }}
        className="surface-card rounded-2xl p-4"
      >
        <h3 className="mb-3 text-sm font-semibold">{parseIsoDate(iso).toLocaleDateString(dateLocale, { weekday: "long", month: "long", day: "numeric" })}</h3>
        {dayEntries.length ? (
          <div className="space-y-2">
            {dayEntries.map((entry) => (
              <button key={entry.id} type="button" onClick={() => onOpenEntry(entry)} className="flex w-full items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-3 py-3 text-left hover:border-[var(--accent-primary)]">
                {(() => {
                  const photo = (photosByEntryId[entry.id] || []).find((item) => item.media_type === "PHOTO");
                  return photo ? <AuthPhoto src={`/api/media/${encodeURIComponent(photo.id)}/thumbnail?size=256`} alt={entry.title || iso} className="h-14 w-14 shrink-0 rounded-lg object-cover" /> : null;
                })()}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{entry.title || t("calendar_untitled_entry")}</span>
                  <span className="block text-xs text-[var(--text-muted)]">{journalEntryLocalTime(entry)}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              </button>
            ))}
          </div>
        ) : (
          <button type="button" onClick={() => onAddEntry(iso)} className="w-full rounded-xl border border-dashed border-[var(--border-strong)] px-4 py-4 text-left text-sm font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]">
            + {t("calendar_add_entry_for_date")}
          </button>
        )}
      </section>
    );
  }

  const weekDates = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + index);
    return toIsoDate(date.getFullYear(), date.getMonth(), date.getDate());
  });
  const quarterMonths = Array.from({ length: 3 }, (_, index) => quarter * 3 + index);
  const yearMonths = Array.from({ length: 12 }, (_, index) => index);

  return (
    <div className="space-y-4">
      <div className="surface-card rounded-3xl p-4 sm:p-5">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <CalendarIcon className="h-5 w-5 shrink-0 text-[var(--accent-primary)]" />
              <h2 className="truncate text-lg font-bold tracking-tight">{title}</h2>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button type="button" onClick={() => moveRange(-1)} aria-label={t("calendar_previous_period")} className="rounded-xl border border-[var(--border-subtle)] p-2 hover:bg-[var(--bg-subtle)]"><ChevronLeft className="h-4 w-4" /></button>
              <button type="button" onClick={() => setAnchorDate(new Date(now.getFullYear(), now.getMonth(), now.getDate()))} className="rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--bg-subtle)]">{t("calendar_today")}</button>
              <button type="button" onClick={() => moveRange(1)} aria-label={t("calendar_next_period")} className="rounded-xl border border-[var(--border-subtle)] p-2 hover:bg-[var(--bg-subtle)]"><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
          <div className="-mx-1 flex flex-wrap gap-1 px-1 pb-1" role="group" aria-label={t("calendar_view_label")}>
            {MODES.map((item) => (
              <button key={item.id} type="button" aria-pressed={mode === item.id} onClick={() => setMode(item.id)} className={`shrink-0 rounded-xl px-3 py-2 text-xs font-semibold transition ${mode === item.id ? "btn-accent" : "border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)]"}`}>
                {t(item.labelKey)}
              </button>
            ))}
          </div>
          <details className="group border-t border-[var(--border-subtle)] pt-2">
            <summary className="w-fit cursor-pointer rounded-lg px-2 py-1 text-xs font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]">
              {t("calendar_jump_to")}
            </summary>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <label className="flex min-w-0 flex-col gap-1 text-[0.6875rem] font-semibold text-[var(--text-muted)]">
                {t("calendar_date")}
                <input
                  type="date"
                  aria-label={t("calendar_date")}
                  value={anchorIso}
                  onChange={(event) => {
                    if (event.target.value) setAnchorDate(parseIsoDate(event.target.value));
                  }}
                  className="min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="flex min-w-0 flex-col gap-1 text-[0.6875rem] font-semibold text-[var(--text-muted)]">
                {t("calendar_month")}
                <input
                  type="month"
                  aria-label={t("calendar_month")}
                  value={`${year}-${String(month + 1).padStart(2, "0")}`}
                  onChange={(event) => setAnchorDate((date) => setCalendarMonth(date, event.target.value))}
                  className="min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="flex min-w-0 flex-col gap-1 text-[0.6875rem] font-semibold text-[var(--text-muted)]">
                {t("calendar_year")}
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={9999}
                  step={1}
                  aria-label={t("calendar_year")}
                  value={year}
                  onChange={(event) => setAnchorDate((date) => setCalendarYear(date, event.target.value))}
                  className="min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                />
              </label>
            </div>
          </details>
        </div>
      </div>

      {mode === "day" && renderDayList(toIsoDate(year, month, anchorDate.getDate()))}
      {mode === "week" && <div className="grid gap-2 md:grid-cols-2">{weekDates.map(renderDayList)}</div>}
      {mode === "month" && renderMonth(year, month, false)}
      {mode === "quarter" && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{quarterMonths.map((monthIndex) => renderMonth(year, monthIndex, true))}</div>}
      {mode === "year" && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{yearMonths.map((monthIndex) => renderMonth(year, monthIndex, true))}</div>}

      {chooserDate && chooserEntries.length > 0 && (
        <div className="motion-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" onClick={() => setChooserDate(null)}>
          <div className="motion-dialog surface-card w-full max-w-md rounded-3xl p-5 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <h3 className="text-base font-bold">{t("calendar_entries_on")} {chooserDate}</h3>
            <div className="mt-3 space-y-2">
              {chooserEntries.map((entry) => (
                <button key={entry.id} type="button" onClick={() => { setChooserDate(null); onOpenEntry(entry); }} className="flex w-full items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-3.5 py-3 text-left transition hover:border-[var(--accent-primary)]">
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold">{entry.title || t("calendar_untitled_entry")}</span><span className="text-xs text-[var(--text-muted)]">{journalEntryLocalTime(entry)}</span></span>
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
