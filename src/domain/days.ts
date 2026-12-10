// Day model: local-date arithmetic and training vs rest days. Pure; dates are 'YYYY-MM-DD'.

import type { Weekday } from '../config/tuning';
import type { LocalDate } from './types';

/** The date n days after (n < 0: before) `date`. Calendar days, DST-safe. */
export function addDays(date: LocalDate, n: number): LocalDate {
  throw new Error('not implemented');
}

/** Day of week of a local date, Date#getDay numbering (0 = Sunday). */
export function weekdayOf(date: LocalDate): Weekday {
  throw new Error('not implemented');
}

/** Monday on or before `date` (side-mission weeks run Monday 00:00 local to Sunday). */
export function weekStartOf(date: LocalDate): LocalDate {
  throw new Error('not implemented');
}

export function isTrainingDay(date: LocalDate, trainingDays: readonly Weekday[]): boolean {
  throw new Error('not implemented');
}

/** Every date from `start` to `end`, both inclusive; empty when end < start. */
export function dateRange(start: LocalDate, end: LocalDate): LocalDate[] {
  throw new Error('not implemented');
}
