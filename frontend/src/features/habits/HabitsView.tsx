import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CalendarDays,
  CalendarRange,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Grid2x2,
  LayoutGrid,
  Plus,
  Sparkles,
  Trash2,
  Trophy,
} from "lucide-react";
import { FanOutControls, useFanOut } from "../../components/FanOutContext";
import { IconTile } from "../../components/IconTile";
import { apiDelete, apiGet, apiPost } from "../../lib/apiClient";
import { useI18n, type MessageKey } from "../../lib/i18n";
import type { Habit } from "../../types/api";
import {
  buildDayCell,
  buildMonthGrid,
  buildQuarterMonths,
  buildYearHeatmap,
  computePeriodStats,
  getPeriodRange,
  toIsoDate,
  WEEKDAY_HEADERS,
  type DayCell,
  type HabitPeriodMode,
  type MonthGrid,
} from "./habitPeriods";

interface HabitsViewProps {
  showToast: (msg: string) => void;
}

const SWATCHES = ["#10b981", "#6366f1", "#f59e0b", "#ec4899", "#0ea5e9", "#8b5cf6"];

const PERIOD_MODES: Array<{ id: HabitPeriodMode; labelKey: MessageKey; icon: typeof CalendarDays }> = [
  { id: "weekly", labelKey: "habits_weekly", icon: CalendarDays },
  { id: "monthly", labelKey: "habits_monthly", icon: CalendarRange },
  { id: "quarterly", labelKey: "habits_quarterly", icon: Grid2x2 },
  { id: "yearly", labelKey: "habits_yearly", icon: LayoutGrid },
];

export function HabitsView({ showToast }: HabitsViewProps) {
  const { t } = useI18n();
  const { closeFanOut } = useFanOut();
  const [mode, setMode] = useState<HabitPeriodMode>("weekly");
  const [offset, setOffset] = useState(0);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState(SWATCHES[0]);
  const [creating, setCreating] = useState(false);

  const todayIso = useMemo(() => toIsoDate(new Date()), []);
  const period = useMemo(() => getPeriodRange(mode, offset), [mode, offset]);
  const rangeQuery = useMemo(
    () => `start_date=${encodeURIComponent(period.startDate)}&end_date=${encodeURIComponent(period.endDate)}`,
    [period.startDate, period.endDate],
  );

  const loadHabits = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiGet<Habit[]>(`/api/habits?${rangeQuery}`);
      setHabits(list);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load habits");
    } finally {
      setLoading(false);
    }
  }, [rangeQuery, showToast]);

  useEffect(() => {
    void loadHabits();
  }, [loadHabits]);

  function handleModeChange(nextMode: HabitPeriodMode) {
    setMode(nextMode);
    setOffset(0);
  }

  async function handleCreate(ev: FormEvent) {
    ev.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setCreating(true);
    try {
      await apiPost<Habit>(`/api/habits?${rangeQuery}`, { name: trimmed, color: newColor });
      setNewName("");
      showToast(t("habits_added"));
      await loadHabits();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to add habit");
    } finally {
      setCreating(false);
    }
  }

  async function toggleDay(habit: Habit, date: string, completed: boolean) {
    if (date > todayIso) return;
    try {
      const updated = completed
        ? await apiDelete<Habit>(
            `/api/habits/${encodeURIComponent(habit.id)}/checkins/${encodeURIComponent(date)}?${rangeQuery}`,
          )
        : await apiPost<Habit>(
            `/api/habits/${encodeURIComponent(habit.id)}/checkins?${rangeQuery}`,
            { check_date: date },
          );
      setHabits((prev) => prev.map((h) => (h.id === habit.id ? updated : h)));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Check-in update failed");
    }
  }

  async function handleDelete(habit: Habit) {
    if (!window.confirm(t("habits_delete_confirm").replace("{name}", habit.name))) return;
    try {
      await apiDelete(`/api/habits/${encodeURIComponent(habit.id)}`);
      setHabits((prev) => prev.filter((h) => h.id !== habit.id));
      showToast(t("habits_deleted"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed");
    }
  }

  const doneToday = habits.filter((h) => h.checked_today).length;
  const todayPct = habits.length > 0 ? Math.round((doneToday / habits.length) * 100) : 0;

  const overallPeriodStats = useMemo(() => {
    let completed = 0;
    let elapsed = 0;
    for (const habit of habits) {
      const stats = computePeriodStats(habit.days, todayIso);
      completed += stats.completed;
      elapsed += stats.elapsed;
    }
    return {
      completed,
      elapsed,
      pct: elapsed > 0 ? Math.round((completed / elapsed) * 100) : 0,
    };
  }, [habits, todayIso]);

  const isWideLayout = mode === "quarterly" || mode === "yearly";

  return (
    <div className="space-y-4 sm:space-y-6">
      <FanOutControls>
        <div className="grid grid-cols-4 gap-2 sm:flex sm:flex-wrap sm:justify-center sm:gap-2.5" role="tablist" aria-label={t("habits_period_view")}>
          {PERIOD_MODES.map((item) => (
            <IconTile
              key={item.id}
              icon={item.icon}
              label={t(item.labelKey)}
              active={mode === item.id}
              onClick={() => {
                handleModeChange(item.id);
                closeFanOut();
              }}
            />
          ))}
        </div>
      </FanOutControls>

      {/* Hero Summary Card */}
      <div className="surface-card relative overflow-hidden rounded-2xl p-3.5 sm:rounded-3xl sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <IconTile
              icon={ChevronLeft}
              label={t("habits_previous_period")}
              showLabel={false}
              onClick={() => setOffset((prev) => prev - 1)}
            />
            <span className="inline-flex min-w-0 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)]">
              <Calendar className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
              <span className="truncate">{period.label}</span>
            </span>
            <IconTile
              icon={ChevronRight}
              label={t("habits_next_period")}
              showLabel={false}
              disabled={offset >= 0}
              onClick={() => setOffset((prev) => Math.min(0, prev + 1))}
            />
          </div>
          {habits.length > 0 && (
            <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-bold text-[var(--accent-primary)]">
              {period.isCurrent && mode === "weekly" ? `${todayPct}%` : `${overallPeriodStats.pct}%`}
            </span>
          )}
        </div>

        {/* Add Habit Form */}
        <form onSubmit={handleCreate} className="mt-3.5 flex flex-col gap-2.5 sm:mt-4 sm:flex-row sm:items-center sm:gap-3">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={t("habits_placeholder")}
            className="flex-1 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2 text-sm outline-none transition focus:border-[var(--accent-primary)] focus:ring-2 focus:ring-[var(--accent-soft)] sm:px-4 sm:py-2.5"
          />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-2">
              {SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setNewColor(swatch)}
                  aria-label={`Select color ${swatch}`}
                  className={`h-5 w-5 rounded-full transition ${
                    newColor === swatch ? "scale-110 ring-2 ring-[var(--accent-primary)] ring-offset-2 ring-offset-[var(--bg-surface)]" : ""
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
            <button
              type="submit"
              disabled={creating || !newName.trim()}
              aria-label={t("habits_add")}
              title={t("habits_add")}
              className="btn-accent inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold shadow-sm disabled:opacity-50 sm:h-auto sm:w-auto sm:px-4 sm:py-2.5"
            >
              <Plus className="h-5 w-5 sm:h-4 sm:w-4" />
              <span className="hidden sm:inline">{t("habits_add")}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Habit Cards */}
      {loading ? (
        <div className={`grid gap-4 ${isWideLayout ? "grid-cols-1" : "md:grid-cols-2"}`}>
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="surface-card h-40 animate-pulse rounded-3xl p-5" />
          ))}
        </div>
      ) : habits.length === 0 ? (
        <div className="surface-card flex flex-col items-center justify-center rounded-3xl px-6 py-14 text-center">
          <Sparkles className="h-10 w-10 text-amber-500" />
          <h2 className="mt-3 text-lg font-semibold">{t("habits_empty_title")}</h2>
          <p className="mt-1 max-w-sm text-sm text-[var(--text-muted)]">{t("habits_empty_desc")}</p>
        </div>
      ) : (
        <div className={`grid gap-4 ${isWideLayout ? "grid-cols-1" : "md:grid-cols-2"}`}>
          {habits.map((habit) => {
            const accent = habit.color || "#10b981";
            const stats = computePeriodStats(habit.days, todayIso);
            const completedSet = new Set(habit.days.filter((d) => d.completed).map((d) => d.date));

            return (
              <div
                key={habit.id}
                className="surface-card group rounded-3xl p-5 transition hover:border-[var(--border-strong)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full shadow-sm"
                      style={{ backgroundColor: accent }}
                    />
                    <div>
                      <h3 className="text-base font-semibold leading-snug">{habit.name}</h3>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)]">
                        <span className="font-semibold text-[var(--text-primary)]">
                          {stats.completed}/{stats.elapsed} ({stats.pct}%)
                        </span>
                        <span>·</span>
                        {mode === "weekly" ? (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                            <Flame className="h-3 w-3" />
                            {t("habits_streak_days").replace("{days}", String(stats.currentStreak))}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                            <Trophy className="h-3 w-3" />
                            {t("habits_best_streak").replace("{days}", String(stats.bestStreak))}
                          </span>
                        )}
                        <span>·</span>
                        <span>{habit.checked_today ? t("habits_done_today") : t("habits_pending_today")}</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(habit)}
                    aria-label={t("habits_delete_named").replace("{name}", habit.name)}
                    className="rounded-xl p-1.5 text-[var(--text-muted)] opacity-70 transition hover:bg-red-500/10 hover:text-red-500 hover:opacity-100"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {mode === "weekly" && (
                  <WeeklyGrid
                    habit={habit}
                    accent={accent}
                    completedSet={completedSet}
                    todayIso={todayIso}
                    onToggle={toggleDay}
                  />
                )}

                {mode === "monthly" && (
                  <MonthlyCalendarGrid
                    habit={habit}
                    accent={accent}
                    grid={buildMonthGrid(period.year, period.monthIndex, completedSet, todayIso)}
                    onToggle={toggleDay}
                  />
                )}

                {mode === "quarterly" && (
                  <QuarterlyCalendarGrid
                    habit={habit}
                    accent={accent}
                    months={buildQuarterMonths(period.year, period.monthIndex, completedSet, todayIso)}
                    onToggle={toggleDay}
                  />
                )}

                {mode === "yearly" && (
                  <YearlyHeatmapGrid
                    habit={habit}
                    accent={accent}
                    year={period.year}
                    completedSet={completedSet}
                    todayIso={todayIso}
                    onToggle={toggleDay}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function WeeklyGrid({
  habit,
  accent,
  completedSet,
  todayIso,
  onToggle,
}: {
  habit: Habit;
  accent: string;
  completedSet: Set<string>;
  todayIso: string;
  onToggle: (habit: Habit, date: string, completed: boolean) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="mt-4 grid grid-cols-7 gap-1.5">
      {habit.days.map((d) => {
        const cell = buildDayCell(d.date, completedSet, todayIso);
        return (
          <button
            key={cell.date}
            type="button"
            disabled={cell.isFuture}
            onClick={() => onToggle(habit, cell.date, cell.completed)}
            title={
              cell.isFuture
                ? `${cell.date} — ${t("habits_upcoming")}`
                : `${cell.date} — ${cell.completed ? t("habits_completed_undo") : t("habits_click_checkin")}`
            }
            className={`flex flex-col items-center justify-center rounded-2xl border py-2 transition ${
              cell.completed
                ? "border-transparent text-white shadow-sm"
                : cell.isFuture
                  ? "cursor-not-allowed border-[var(--border-subtle)] bg-[var(--bg-subtle)]/35 text-[var(--text-muted)] opacity-45"
                  : cell.isToday
                    ? "border-[var(--accent-primary)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 text-[var(--text-muted)] hover:border-[var(--border-strong)]"
            }`}
            style={cell.completed ? { backgroundColor: accent } : undefined}
          >
            <span className="text-[10px] font-medium uppercase opacity-80">{cell.weekdayShort}</span>
            <span className="mt-0.5 text-xs font-bold">{cell.day}</span>
            <span className="mt-1 flex h-4 w-4 items-center justify-center">
              {cell.completed ? (
                <Check className="h-3.5 w-3.5 stroke-[3]" />
              ) : (
                <span className="h-1.5 w-1.5 rounded-full bg-current opacity-30" />
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function MonthlyCalendarGrid({
  habit,
  accent,
  grid,
  onToggle,
}: {
  habit: Habit;
  accent: string;
  grid: MonthGrid;
  onToggle: (habit: Habit, date: string, completed: boolean) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="mt-4">
      <div className="mb-1.5 grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        {WEEKDAY_HEADERS.map((wd) => (
          <span key={wd}>{wd.slice(0, 2)}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {grid.cells.map((cell, idx) =>
          cell === null ? (
            <div key={`blank-${idx}`} className="h-9" />
          ) : (
            <button
              key={cell.date}
              type="button"
              disabled={cell.isFuture}
              onClick={() => onToggle(habit, cell.date, cell.completed)}
              title={
                cell.isFuture
                  ? `${cell.date} — ${t("habits_upcoming")}`
                  : `${cell.date} — ${cell.completed ? t("habits_completed_undo") : t("habits_click_checkin")}`
              }
              className={`flex h-9 items-center justify-center rounded-xl border text-xs font-semibold transition ${
                cell.completed
                  ? "border-transparent text-white shadow-sm"
                  : cell.isFuture
                    ? "cursor-not-allowed border-transparent bg-[var(--bg-subtle)]/35 text-[var(--text-muted)] opacity-40"
                    : cell.isToday
                      ? "border-[var(--accent-primary)] bg-[var(--bg-subtle)] text-[var(--text-primary)] ring-1 ring-[var(--accent-soft)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
              }`}
              style={cell.completed ? { backgroundColor: accent } : undefined}
            >
              {cell.day}
            </button>
          ),
        )}
      </div>
    </div>
  );
}

function QuarterlyCalendarGrid({
  habit,
  accent,
  months,
  onToggle,
}: {
  habit: Habit;
  accent: string;
  months: MonthGrid[];
  onToggle: (habit: Habit, date: string, completed: boolean) => void;
}) {
  return (
    <div className="mt-4 grid gap-4 sm:grid-cols-3">
      {months.map((m) => (
        <div
          key={`${m.year}-${m.monthIndex}`}
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 p-3"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-primary)]">{m.shortTitle}</span>
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              {m.completedCount}/{m.elapsedCount} ({m.pct}%)
            </span>
          </div>
          <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-[var(--text-muted)]">
            {WEEKDAY_HEADERS.map((wd) => (
              <span key={wd}>{wd[0]}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {m.cells.map((cell, idx) =>
              cell === null ? (
                <div key={`q-blank-${idx}`} className="aspect-square" />
              ) : (
                <QuarterDaySquare
                  key={cell.date}
                  cell={cell}
                  accent={accent}
                  onClick={() => onToggle(habit, cell.date, cell.completed)}
                />
              ),
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function QuarterDaySquare({
  cell,
  accent,
  onClick,
}: {
  cell: DayCell;
  accent: string;
  onClick: () => void;
}) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      disabled={cell.isFuture}
      onClick={onClick}
      title={
        cell.isFuture
          ? `${cell.date} — ${t("habits_upcoming")}`
          : `${cell.date} — ${cell.completed ? t("habits_completed_undo") : t("habits_click_checkin")}`
      }
      className={`flex aspect-square items-center justify-center rounded-md text-[10px] font-semibold transition ${
        cell.completed
          ? "text-white"
          : cell.isFuture
            ? "cursor-not-allowed bg-[var(--bg-subtle)]/40 text-[var(--text-muted)] opacity-35"
            : cell.isToday
              ? "border border-[var(--accent-primary)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
              : "bg-[var(--bg-surface)]/80 text-[var(--text-muted)] hover:border hover:border-[var(--border-strong)]"
      }`}
      style={cell.completed ? { backgroundColor: accent } : undefined}
    >
      {cell.day}
    </button>
  );
}

function YearlyHeatmapGrid({
  habit,
  accent,
  year,
  completedSet,
  todayIso,
  onToggle,
}: {
  habit: Habit;
  accent: string;
  year: number;
  completedSet: Set<string>;
  todayIso: string;
  onToggle: (habit: Habit, date: string, completed: boolean) => void;
}) {
  const { t } = useI18n();
  const heatmap = useMemo(() => buildYearHeatmap(year, completedSet, todayIso), [year, completedSet, todayIso]);

  return (
    <div className="mt-4 space-y-4">
      {/* 53-week GitHub-style contribution heatmap */}
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex flex-col gap-1">
          {/* Month labels row */}
          <div className="relative ml-7 h-4" style={{ width: `${heatmap.weeks.length * 14}px` }}>
            {heatmap.monthLabels.map((m) => (
              <span
                key={m.label}
                className="absolute top-0 text-[10px] font-medium text-[var(--text-muted)]"
                style={{ left: `${m.col * 14}px` }}
              >
                {m.label}
              </span>
            ))}
          </div>

          <div className="flex gap-1.5">
            {/* Weekday labels column */}
            <div className="grid w-5 grid-rows-7 gap-[3px] text-[10px] font-medium text-[var(--text-muted)]">
              <span className="leading-[11px]">{t("habits_day_monday_short")}</span>
              <span />
              <span className="leading-[11px]">{t("habits_day_wednesday_short")}</span>
              <span />
              <span className="leading-[11px]">{t("habits_day_friday_short")}</span>
              <span />
              <span />
            </div>

            {/* Week columns */}
            <div className="flex gap-[3px]">
              {heatmap.weeks.map((week, wIdx) => (
                <div key={`w-${wIdx}`} className="grid grid-rows-7 gap-[3px]">
                  {week.map((cell, dIdx) =>
                    cell === null ? (
                      <span key={`y-blank-${wIdx}-${dIdx}`} className="h-[11px] w-[11px]" />
                    ) : (
                      <button
                        key={cell.date}
                        type="button"
                        disabled={cell.isFuture}
                        onClick={() => onToggle(habit, cell.date, cell.completed)}
                        title={
                          cell.isFuture
                            ? `${cell.date} — ${t("habits_upcoming")}`
                            : `${cell.date} — ${cell.completed ? t("habits_completed_undo") : t("habits_click_checkin")}`
                        }
                        aria-label={`${cell.date} ${cell.completed ? t("habits_completed") : t("habits_not_completed")}`}
                        className={`h-[11px] w-[11px] rounded-[2.5px] transition ${
                          cell.completed
                            ? ""
                            : cell.isFuture
                              ? "cursor-not-allowed bg-[var(--bg-subtle)]/40 opacity-35"
                              : cell.isToday
                                ? "bg-[var(--bg-subtle)] ring-1 ring-[var(--accent-primary)]"
                                : "bg-[var(--bg-subtle)] hover:ring-1 hover:ring-[var(--border-strong)]"
                        }`}
                        style={cell.completed ? { backgroundColor: accent } : undefined}
                      />
                    ),
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 12-Month Breakdown Strip */}
      <div className="grid grid-cols-6 gap-2 sm:grid-cols-12">
        {heatmap.monthlyBars.map((bar) => (
          <div
            key={bar.monthIndex}
            title={`${bar.shortTitle} ${year}: ${bar.completed}/${bar.elapsed} (${bar.pct}%)`}
            className="flex flex-col items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 px-1.5 py-2"
          >
            <div className="flex h-10 w-2.5 items-end overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="w-full rounded-full transition-all duration-300"
                style={{
                  height: `${bar.pct}%`,
                  backgroundColor: accent,
                  opacity: bar.completed > 0 ? 1 : 0.2,
                }}
              />
            </div>
            <span className="text-[10px] font-semibold text-[var(--text-muted)]">{bar.shortTitle}</span>
            <span className="text-[10px] font-medium text-[var(--text-secondary)]">
              {bar.elapsed > 0 ? `${bar.pct}%` : "—"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
