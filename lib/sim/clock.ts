// The simulated calendar. Day 0 is Monday 2026-03-02; `worlds.sim_date` and every
// other date column hold real dates, and code works in day numbers.

export const DAY0 = "2026-03-02";
const DAY_MS = 86_400_000;
const day0Ms = Date.parse(`${DAY0}T00:00:00Z`);

export function dayToDate(day: number): string {
  return new Date(day0Ms + day * DAY_MS).toISOString().slice(0, 10);
}

export function dateToDay(date: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - day0Ms) / DAY_MS);
}

// 0 = Monday ... 6 = Sunday, since day 0 is a Monday.
export function weekday(day: number): number {
  return ((day % 7) + 7) % 7;
}
