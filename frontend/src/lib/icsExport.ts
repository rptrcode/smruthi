/** RFC-5545 .ics calendar event generator for Tasks and Records. */

export interface CalendarEventInput {
  uid: string;
  title: string;
  description?: string;
  date: string; // YYYY-MM-DD
  time?: string | null; // HH:MM (24h, optional -> all-day if omitted)
  durationMinutes?: number;
}

function escapeIcsText(raw: string): string {
  return raw
    .replaceAll("\\", "\\\\")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,")
    .replaceAll("\r\n", "\\n")
    .replaceAll("\n", "\\n");
}

function formatUtcStamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function addMinutesToLocalDateTime(isoDate: string, hhmm: string, minutes: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const [hh, mm] = hhmm.split(":").map(Number);
  const dt = new Date(y, m - 1, d, hh, mm + minutes, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}T${pad(dt.getHours())}${pad(dt.getMinutes())}00`;
}

export function buildIcsContent(event: CalendarEventInput, now = new Date()): string {
  const compactDate = event.date.replaceAll("-", "");
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Smruthi//Personal PWA//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${escapeIcsText(event.uid)}@smruthi.local`,
    `DTSTAMP:${formatUtcStamp(now)}`,
  ];

  if (event.time && /^\d{2}:\d{2}$/.test(event.time)) {
    const startTime = `${compactDate}T${event.time.replace(":", "")}00`;
    const endTime = addMinutesToLocalDateTime(event.date, event.time, event.durationMinutes ?? 30);
    lines.push(`DTSTART:${startTime}`);
    lines.push(`DTEND:${endTime}`);
  } else {
    const [y, m, d] = event.date.split("-").map(Number);
    const nextDay = new Date(y, m - 1, d + 1);
    const pad = (n: number) => String(n).padStart(2, "0");
    const endDate = `${nextDay.getFullYear()}${pad(nextDay.getMonth() + 1)}${pad(nextDay.getDate())}`;
    lines.push(`DTSTART;VALUE=DATE:${compactDate}`);
    lines.push(`DTEND;VALUE=DATE:${endDate}`);
  }

  lines.push(`SUMMARY:${escapeIcsText(event.title)}`);
  if (event.description?.trim()) {
    lines.push(`DESCRIPTION:${escapeIcsText(event.description.trim())}`);
  }
  lines.push("END:VEVENT", "END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

export function downloadIcsEvent(event: CalendarEventInput): void {
  const content = buildIcsContent(event);
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safeSlug = event.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "smruthi-event";
  a.href = url;
  a.download = `${safeSlug}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
