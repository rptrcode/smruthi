import type { HabitDayStatus } from "../../types/api";

export type HabitPeriodMode = "weekly" | "monthly" | "quarterly" | "yearly";

export interface PeriodRange {
  mode: HabitPeriodMode;
  startDate: string;
  endDate: string;
  label: string;
  year: number;
  monthIndex: number; // 0-based start month for monthly/quarterly
  isCurrent: boolean;
}

export interface DayCell {
  date: string;
  day: number;
  weekdayShort: string;
  completed: boolean;
  isToday: boolean;
  isFuture: boolean;
}

export interface MonthGrid {
  year: number;
  monthIndex: number;
  title: string;
  shortTitle: string;
  cells: Array<DayCell | null>;
  completedCount: number;
  elapsedCount: number;
  pct: number;
}

export interface YearMonthBar {
  monthIndex: number;
  shortTitle: string;
  initial: string;
  completed: number;
  elapsed: number;
  pct: number;
}

export interface YearHeatmap {
  weeks: Array<Array<DayCell | null>>;
  monthLabels: Array<{ col: number; label: string }>;
  monthlyBars: YearMonthBar[];
}

export interface PeriodStats {
  completed: number;
  elapsed: number;
  pct: number;
  currentStreak: number;
  bestStreak: number;
}

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_FULL = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
export const WEEKDAY_HEADERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Monday = 0 ... Sunday = 6 */
function mondayIndex(d: Date): number {
  return (d.getDay() + 6) % 7;
}

export function getPeriodRange(mode: HabitPeriodMode, offset: number, now: Date = new Date()): PeriodRange {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (mode === "weekly") {
    const start = new Date(today);
    start.setDate(today.getDate() - mondayIndex(today) + offset * 7);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
    const sameYear = start.getFullYear() === end.getFullYear();
    const label = sameMonth
      ? `${MONTH_SHORT[start.getMonth()]} ${start.getDate()} – ${end.getDate()}, ${end.getFullYear()}`
      : sameYear
        ? `${MONTH_SHORT[start.getMonth()]} ${start.getDate()} – ${MONTH_SHORT[end.getMonth()]} ${end.getDate()}, ${end.getFullYear()}`
        : `${MONTH_SHORT[start.getMonth()]} ${start.getDate()}, ${start.getFullYear()} – ${MONTH_SHORT[end.getMonth()]} ${end.getDate()}, ${end.getFullYear()}`;
    return {
      mode,
      startDate: toIsoDate(start),
      endDate: toIsoDate(end),
      label,
      year: start.getFullYear(),
      monthIndex: start.getMonth(),
      isCurrent: offset === 0,
    };
  }

  if (mode === "monthly") {
    const start = new Date(today.getFullYear(), today.getMonth() + offset, 1);
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
    return {
      mode,
      startDate: toIsoDate(start),
      endDate: toIsoDate(end),
      label: `${MONTH_FULL[start.getMonth()]} ${start.getFullYear()}`,
      year: start.getFullYear(),
      monthIndex: start.getMonth(),
      isCurrent: offset === 0,
    };
  }

  if (mode === "quarterly") {
    const currentQuarter = Math.floor(today.getMonth() / 3);
    const totalQuarters = today.getFullYear() * 4 + currentQuarter + offset;
    const year = Math.floor(totalQuarters / 4);
    const q = ((totalQuarters % 4) + 4) % 4; // 0..3
    const startMonth = q * 3;
    const start = new Date(year, startMonth, 1);
    const end = new Date(year, startMonth + 3, 0);
    return {
      mode,
      startDate: toIsoDate(start),
      endDate: toIsoDate(end),
      label: `Q${q + 1} ${year} (${MONTH_SHORT[startMonth]} – ${MONTH_SHORT[startMonth + 2]})`,
      year,
      monthIndex: startMonth,
      isCurrent: offset === 0,
    };
  }

  // yearly
  const year = today.getFullYear() + offset;
  return {
    mode,
    startDate: `${year}-01-01`,
    endDate: `${year}-12-31`,
    label: String(year),
    year,
    monthIndex: 0,
    isCurrent: offset === 0,
  };
}

export function buildDayCell(iso: string, completedSet: Set<string>, todayIso: string): DayCell {
  const dt = parseIsoDate(iso);
  return {
    date: iso,
    day: dt.getDate(),
    weekdayShort: WEEKDAY_HEADERS[mondayIndex(dt)],
    completed: completedSet.has(iso),
    isToday: iso === todayIso,
    isFuture: iso > todayIso,
  };
}

export function buildMonthGrid(
  year: number,
  monthIndex: number,
  completedSet: Set<string>,
  todayIso: string,
): MonthGrid {
  const firstDay = new Date(year, monthIndex, 1);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const leadingBlanks = mondayIndex(firstDay);

  const cells: Array<DayCell | null> = [];
  for (let i = 0; i < leadingBlanks; i += 1) {
    cells.push(null);
  }

  let completedCount = 0;
  let elapsedCount = 0;
  for (let d = 1; d <= daysInMonth; d += 1) {
    const iso = toIsoDate(new Date(year, monthIndex, d));
    const cell = buildDayCell(iso, completedSet, todayIso);
    if (!cell.isFuture) {
      elapsedCount += 1;
      if (cell.completed) completedCount += 1;
    }
    cells.push(cell);
  }

  return {
    year,
    monthIndex,
    title: `${MONTH_FULL[monthIndex]} ${year}`,
    shortTitle: MONTH_SHORT[monthIndex],
    cells,
    completedCount,
    elapsedCount,
    pct: elapsedCount > 0 ? Math.round((completedCount / elapsedCount) * 100) : 0,
  };
}

export function buildQuarterMonths(
  year: number,
  startMonthIndex: number,
  completedSet: Set<string>,
  todayIso: string,
): MonthGrid[] {
  return [0, 1, 2].map((delta) => buildMonthGrid(year, startMonthIndex + delta, completedSet, todayIso));
}

export function buildYearHeatmap(
  year: number,
  completedSet: Set<string>,
  todayIso: string,
): YearHeatmap {
  const jan1 = new Date(year, 0, 1);
  const dec31 = new Date(year, 11, 31);
  const leadingBlanks = mondayIndex(jan1);

  const weeks: Array<Array<DayCell | null>> = [];
  let currentWeek: Array<DayCell | null> = [];
  for (let i = 0; i < leadingBlanks; i += 1) {
    currentWeek.push(null);
  }

  const monthLabels: Array<{ col: number; label: string }> = [];
  const seenMonths = new Set<number>();

  const monthlyCounts = Array.from({ length: 12 }, (_, idx) => ({
    monthIndex: idx,
    shortTitle: MONTH_SHORT[idx],
    initial: MONTH_SHORT[idx][0],
    completed: 0,
    elapsed: 0,
    pct: 0,
  }));

  for (let dt = new Date(jan1); dt <= dec31; dt.setDate(dt.getDate() + 1)) {
    const m = dt.getMonth();
    if (!seenMonths.has(m)) {
      seenMonths.add(m);
      monthLabels.push({ col: weeks.length, label: MONTH_SHORT[m] });
    }
    const iso = toIsoDate(dt);
    const cell = buildDayCell(iso, completedSet, todayIso);
    if (!cell.isFuture) {
      monthlyCounts[m].elapsed += 1;
      if (cell.completed) monthlyCounts[m].completed += 1;
    }
    currentWeek.push(cell);
    if (currentWeek.length === 7) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
  }

  if (currentWeek.length > 0) {
    while (currentWeek.length < 7) currentWeek.push(null);
    weeks.push(currentWeek);
  }

  for (const bar of monthlyCounts) {
    bar.pct = bar.elapsed > 0 ? Math.round((bar.completed / bar.elapsed) * 100) : 0;
  }

  return {
    weeks,
    monthLabels,
    monthlyBars: monthlyCounts,
  };
}

export function computePeriodStats(days: HabitDayStatus[], todayIso: string): PeriodStats {
  let completed = 0;
  let elapsed = 0;
  let bestStreak = 0;
  let running = 0;

  for (const d of days) {
    if (d.date > todayIso) continue;
    elapsed += 1;
    if (d.completed) {
      completed += 1;
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else {
      running = 0;
    }
  }

  // Current streak counting backwards from the last elapsed day in the window
  let currentStreak = 0;
  for (let i = days.length - 1; i >= 0; i -= 1) {
    const d = days[i];
    if (d.date > todayIso) continue;
    if (d.completed) currentStreak += 1;
    else break;
  }

  return {
    completed,
    elapsed,
    pct: elapsed > 0 ? Math.round((completed / elapsed) * 100) : 0,
    currentStreak,
    bestStreak,
  };
}
