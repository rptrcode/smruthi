import { describe, expect, it } from "vitest";
import { journalEntryLocalDate, journalEntryLocalTime, localDateTimeToUtc } from "./journalTime";
import type { JournalEntry } from "../types/api";

const utcEntry: JournalEntry = {
  id: "imported",
  journal_id: "daily",
  title: "Imported memory",
  body: "",
  entry_date: "2024-01-01",
  time_label: "01:00:00",
  entry_at_utc: "2024-01-01T01:00:00.000000Z",
  tags: [],
  tracker_values: [],
  media: [],
};

describe("journal local-time display", () => {
  it("derives the displayed date and time from a UTC instant", () => {
    const local = new Date(utcEntry.entry_at_utc!);
    const expectedDate = `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, "0")}-${String(local.getDate()).padStart(2, "0")}`;
    const expectedTime = `${String(local.getHours()).padStart(2, "0")}:${String(local.getMinutes()).padStart(2, "0")}:${String(local.getSeconds()).padStart(2, "0")}`;

    expect(journalEntryLocalDate(utcEntry)).toBe(expectedDate);
    expect(journalEntryLocalTime(utcEntry)).toBe(expectedTime);
  });

  it("keeps legacy local date and time labels unchanged", () => {
    const legacyEntry = { ...utcEntry, entry_at_utc: null, entry_date: "2020-03-04", time_label: "9:15 PM IST" };
    expect(journalEntryLocalDate(legacyEntry)).toBe("2020-03-04");
    expect(journalEntryLocalTime(legacyEntry)).toBe("9:15 PM IST");
  });

  it("converts an edited local date and time back to UTC", () => {
    const expected = new Date("2024-01-02T03:04:05").toISOString();
    expect(localDateTimeToUtc("2024-01-02", "03:04:05")).toBe(expected);
  });
});
