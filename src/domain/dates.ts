// Pure date helpers. Callers pass the Date in (from src/platform/clock.ts in app code).

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** Local calendar date as 'YYYY-MM-DD' (local time, not UTC). */
export function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}
