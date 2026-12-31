export function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parseIsoDate(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function setCalendarMonth(date: Date, value: string): Date {
  const [year, month] = value.split("-").map(Number);
  if (!year || !month) return date;
  return withClampedDay(year, month - 1, date.getDate());
}

export function setCalendarYear(date: Date, value: string): Date {
  const year = Number(value);
  if (!Number.isInteger(year) || year < 1 || year > 9999) return date;
  return withClampedDay(year, date.getMonth(), date.getDate());
}

function withClampedDay(year: number, monthIndex: number, day: number): Date {
  const lastDayDate = new Date(0);
  lastDayDate.setFullYear(year, monthIndex + 1, 0);
  const result = new Date(0);
  result.setFullYear(year, monthIndex, Math.min(day, lastDayDate.getDate()));
  return result;
}
