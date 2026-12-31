import type { JournalEntry } from "../types/api";

function canonicalDate(entry: JournalEntry): Date | null {
  if (!entry.entry_at_utc) return null;
  const value = new Date(entry.entry_at_utc);
  return Number.isNaN(value.getTime()) ? null : value;
}

function localDateString(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function journalEntryLocalDate(entry: JournalEntry): string {
  const date = canonicalDate(entry);
  return date ? localDateString(date) : entry.entry_date;
}

export function journalEntryLocalTime(entry: JournalEntry): string {
  const date = canonicalDate(entry);
  if (!date) return entry.time_label;
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}:${String(date.getSeconds()).padStart(2, "0")}`;
}

export function utcTimestampLocalLabel(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return timestamp;
  return `${localDateString(date)} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}:${String(date.getSeconds()).padStart(2, "0")}`;
}

export function journalEntryLocalDateTimeLabel(entry: JournalEntry): string {
  return entry.entry_at_utc
    ? utcTimestampLocalLabel(entry.entry_at_utc)
    : `${journalEntryLocalDate(entry)} ${journalEntryLocalTime(entry)}`;
}

export function localDateTimeToUtc(date: string, time: string): string {
  const normalizedTime = /^\d{2}:\d{2}$/.test(time) ? `${time}:00` : time;
  const value = new Date(`${date}T${normalizedTime}`);
  if (Number.isNaN(value.getTime())) throw new Error("Invalid journal date or time");
  return value.toISOString();
}
