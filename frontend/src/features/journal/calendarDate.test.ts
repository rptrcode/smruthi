import { describe, expect, it } from "vitest";
import { parseIsoDate, setCalendarMonth, setCalendarYear, toIsoDate } from "./calendarDate";

describe("journal calendar date navigation", () => {
  it("round-trips local calendar dates without UTC shifts", () => {
    const parsed = parseIsoDate("2027-01-01");
    expect(toIsoDate(parsed.getFullYear(), parsed.getMonth(), parsed.getDate())).toBe("2027-01-01");
  });

  it("moves across month and year boundaries while clamping the selected day", () => {
    expect(toIsoDate(...dateParts(setCalendarMonth(new Date(2026, 11, 31), "2027-02")))).toBe("2027-02-28");
    expect(toIsoDate(...dateParts(setCalendarMonth(new Date(2027, 0, 31), "2027-03")))).toBe("2027-03-31");
  });

  it("clamps leap day when changing to a non-leap year and preserves it for a leap year", () => {
    expect(toIsoDate(...dateParts(setCalendarYear(new Date(2024, 1, 29), "2025")))).toBe("2025-02-28");
    expect(toIsoDate(...dateParts(setCalendarYear(new Date(2024, 1, 29), "2028")))).toBe("2028-02-29");
  });

  it("ignores invalid month and year values", () => {
    const current = new Date(2026, 4, 15);
    expect(setCalendarMonth(current, "")).toBe(current);
    expect(setCalendarYear(current, "0")).toBe(current);
    expect(setCalendarYear(current, "not-a-year")).toBe(current);
  });
});

function dateParts(date: Date): [number, number, number] {
  return [date.getFullYear(), date.getMonth(), date.getDate()];
}
