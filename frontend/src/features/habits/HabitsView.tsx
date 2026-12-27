import { FormEvent, useEffect, useState } from "react";
import { Check, Flame, Plus, Sparkles, Trash2 } from "lucide-react";
import { apiDelete, apiGet, apiPost } from "../../lib/apiClient";
import type { Habit } from "../../types/api";

interface HabitsViewProps {
  showToast: (msg: string) => void;
}

const SWATCHES = ["#10b981", "#6366f1", "#f59e0b", "#ec4899", "#0ea5e9", "#8b5cf6"];

function computeStreak(habit: Habit): number {
  let streak = 0;
  for (let i = habit.days.length - 1; i >= 0; i -= 1) {
    if (habit.days[i].completed) streak += 1;
    else break;
  }
  return streak;
}

function formatDayChip(isoDate: string): { weekday: string; day: string } {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return {
    weekday: dt.toLocaleDateString(undefined, { weekday: "short" }),
    day: String(d),
  };
}

export function HabitsView({ showToast }: HabitsViewProps) {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState(SWATCHES[0]);
  const [creating, setCreating] = useState(false);

  async function loadHabits() {
    try {
      const list = await apiGet<Habit[]>("/api/habits");
      setHabits(list);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load habits");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadHabits();
  }, []);

  async function handleCreate(ev: FormEvent) {
    ev.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setCreating(true);
    try {
      await apiPost<Habit>("/api/habits", { name: trimmed, color: newColor });
      setNewName("");
      showToast("Habit added");
      await loadHabits();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to add habit");
    } finally {
      setCreating(false);
    }
  }

  async function toggleDay(habit: Habit, date: string, completed: boolean) {
    try {
      const updated = completed
        ? await apiDelete<Habit>(`/api/habits/${encodeURIComponent(habit.id)}/checkins/${encodeURIComponent(date)}`)
        : await apiPost<Habit>(`/api/habits/${encodeURIComponent(habit.id)}/checkins`, { check_date: date });
      setHabits((prev) => prev.map((h) => (h.id === habit.id ? updated : h)));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Check-in update failed");
    }
  }

  async function handleDelete(habit: Habit) {
    if (!window.confirm(`Delete habit “${habit.name}” and its check-ins?`)) return;
    try {
      await apiDelete(`/api/habits/${encodeURIComponent(habit.id)}`);
      setHabits((prev) => prev.filter((h) => h.id !== habit.id));
      showToast("Habit deleted");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed");
    }
  }

  const doneToday = habits.filter((h) => h.checked_today).length;
  const pct = habits.length > 0 ? Math.round((doneToday / habits.length) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Hero Summary Card */}
      <div className="surface-card relative overflow-hidden rounded-3xl p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
              <Flame className="h-3.5 w-3.5" />
              <span>Daily Rhythm</span>
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight">Habits</h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              {habits.length === 0
                ? "Build your daily rhythm with one-tap 7-day check-ins."
                : `${doneToday} of ${habits.length} completed today (${pct}%)`}
            </p>
          </div>
          {habits.length > 0 && (
            <div className="w-full sm:w-52">
              <div className="mb-1.5 flex justify-between text-xs font-medium text-[var(--text-muted)]">
                <span>Today’s progress</span>
                <span className="font-semibold text-[var(--text-primary)]">{pct}%</span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <form onSubmit={handleCreate} className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Add a daily habit (e.g., Morning walk, Read 20 pages)…"
            className="flex-1 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
          />
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-2">
              {SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setNewColor(swatch)}
                  aria-label={`Select color ${swatch}`}
                  className={`h-5 w-5 rounded-full transition ${
                    newColor === swatch ? "scale-110 ring-2 ring-indigo-500 ring-offset-2 ring-offset-[var(--bg-surface)]" : ""
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
            <button
              type="submit"
              disabled={creating || !newName.trim()}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>Add</span>
            </button>
          </div>
        </form>
      </div>

      {/* Habit Cards */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="surface-card h-36 animate-pulse rounded-3xl p-5" />
          ))}
        </div>
      ) : habits.length === 0 ? (
        <div className="surface-card flex flex-col items-center justify-center rounded-3xl px-6 py-14 text-center">
          <Sparkles className="h-10 w-10 text-amber-500" />
          <h2 className="mt-3 text-lg font-semibold">No habits yet</h2>
          <p className="mt-1 max-w-sm text-sm text-[var(--text-muted)]">
            Add your first daily habit above to start tracking 7-day consistency.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {habits.map((habit) => {
            const streak = computeStreak(habit);
            const accent = habit.color || "#10b981";
            return (
              <div key={habit.id} className="surface-card group rounded-3xl p-5 transition hover:border-[var(--border-strong)]">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full shadow-sm"
                      style={{ backgroundColor: accent }}
                    />
                    <div>
                      <h3 className="text-base font-semibold leading-snug">{habit.name}</h3>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--text-muted)]">
                        <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                          <Flame className="h-3 w-3" />
                          {streak}d streak
                        </span>
                        <span>·</span>
                        <span>{habit.checked_today ? "Done today" : "Pending today"}</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(habit)}
                    aria-label={`Delete ${habit.name}`}
                    className="rounded-xl p-1.5 text-[var(--text-muted)] opacity-70 transition hover:bg-red-500/10 hover:text-red-500 hover:opacity-100"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-7 gap-1.5">
                  {habit.days.map((d, idx) => {
                    const { weekday, day } = formatDayChip(d.date);
                    const isToday = idx === habit.days.length - 1;
                    return (
                      <button
                        key={d.date}
                        type="button"
                        onClick={() => toggleDay(habit, d.date, d.completed)}
                        title={`${d.date} — ${d.completed ? "Completed (click to undo)" : "Click to check in"}`}
                        className={`flex flex-col items-center justify-center rounded-2xl border py-2 transition ${
                          d.completed
                            ? "border-transparent text-white shadow-sm"
                            : isToday
                              ? "border-indigo-500/50 bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-indigo-500"
                              : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 text-[var(--text-muted)] hover:border-[var(--border-strong)]"
                        }`}
                        style={d.completed ? { backgroundColor: accent } : undefined}
                      >
                        <span className="text-[10px] font-medium uppercase opacity-80">{weekday}</span>
                        <span className="mt-0.5 text-xs font-bold">{day}</span>
                        <span className="mt-1 flex h-4 w-4 items-center justify-center">
                          {d.completed ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : <span className="h-1.5 w-1.5 rounded-full bg-current opacity-30" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
