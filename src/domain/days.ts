// Day model: local-date arithmetic and training vs rest days. Pure; dates are 'YYYY-MM-DD'.
// Local dates parse as local (new Date(y, m - 1, d)), never new Date('YYYY-MM-DD') (UTC).

import type { Weekday } from '../config/tuning';
import { localDateKey } from './dates';
import type { LocalDate } from './types';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A local date as a Date at local midnight. Throws on a malformed or impossible date. */
export function parseLocalDate(date: LocalDate): Date {
  const m = DATE_RE.exec(date);
  if (!m) throw new Error(`Not a local date (YYYY-MM-DD): '${date}'`);
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (localDateKey(d) !== date) throw new Error(`Not a calendar date: '${date}'`);
  return d;
}

/** The date n days after (n < 0: before) `date`. Calendar days, DST-safe. */
export function addDays(date: LocalDate, n: number): LocalDate {
  const d = parseLocalDate(date);
  // Noon avoids DST gaps at midnight; the Date constructor normalises day overflow.
  return localDateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12));
}

/** Day of week of a local date, Date#getDay numbering (0 = Sunday). */
export function weekdayOf(date: LocalDate): Weekday {
  return parseLocalDate(date).getDay() as Weekday;
}

/** Monday on or before `date` (side-mission weeks run Monday 00:00 local to Sunday). */
export function weekStartOf(date: LocalDate): LocalDate {
  return addDays(date, -((weekdayOf(date) + 6) % 7));
}

export function isTrainingDay(date: LocalDate, trainingDays: readonly Weekday[]): boolean {
  return trainingDays.includes(weekdayOf(date));
}

/** Every date from `start` to `end`, both inclusive; empty when end < start. */
export function dateRange(start: LocalDate, end: LocalDate): LocalDate[] {
  parseLocalDate(end);
  const out: LocalDate[] = [];
  // 'YYYY-MM-DD' strings order the same as the dates they name.
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}
