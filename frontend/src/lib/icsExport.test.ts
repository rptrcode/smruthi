import { describe, expect, it } from "vitest";
import { buildIcsContent } from "./icsExport";

describe("Phase 5.9C .ics Calendar Export", () => {
  it("generates a timed VEVENT when reminder_time is provided", () => {
    const ics = buildIcsContent(
      {
        uid: "task-123",
        title: "Dentist, Checkup; Clinic",
        description: "Bring insurance card\nArrive 10m early",
        date: "2026-12-28",
        time: "14:30",
        durationMinutes: 45,
      },
      new Date("2026-12-27T05:00:00Z"),
    );

    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("UID:task-123@smruthi.local");
    expect(ics).toContain("DTSTART:20261228T143000");
    expect(ics).toContain("DTEND:20261228T151500");
    expect(ics).toContain("SUMMARY:Dentist\\, Checkup\\; Clinic");
    expect(ics).toContain("DESCRIPTION:Bring insurance card\\nArrive 10m early");
  });

  it("generates an all-day VEVENT when no time is provided", () => {
    const ics = buildIcsContent(
      {
        uid: "rec-456",
        title: "Passport Renewal",
        date: "2027-01-15",
      },
      new Date("2026-12-27T05:00:00Z"),
    );

    expect(ics).toContain("DTSTART;VALUE=DATE:20270115");
    expect(ics).toContain("DTEND;VALUE=DATE:20270116");
    expect(ics).toContain("SUMMARY:Passport Renewal");
  });
});
