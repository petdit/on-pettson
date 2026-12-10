import { DEFAULT_TRAINING_DAYS } from '../../config/tuning';
import { localDateKey } from '../dates';
import { addDays, dateRange, isTrainingDay, parseLocalDate, weekdayOf, weekStartOf } from '../days';

describe('parseLocalDate', () => {
  it('parses as local midnight, not UTC', () => {
    const d = parseLocalDate('2026-06-01');
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 5, 1]);
    expect(localDateKey(d)).toBe('2026-06-01');
  });

  it('rejects malformed dates', () => {
    expect(() => parseLocalDate('2026-6-1')).toThrow();
    expect(() => parseLocalDate('2026-02-30')).toThrow();
    expect(() => parseLocalDate('')).toThrow();
  });
});

describe('addDays', () => {
  it('moves forward and back by calendar days', () => {
    expect(addDays('2026-06-01', 1)).toBe('2026-06-02');
    expect(addDays('2026-06-01', -1)).toBe('2026-05-31');
    expect(addDays('2026-06-01', 0)).toBe('2026-06-01');
    expect(addDays('2026-06-01', 29)).toBe('2026-06-30');
  });

  it('rolls over month, year and leap day', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
  });

  it('is one calendar day across DST changes (no 23/25 h drift)', () => {
    // EU and US DST transition weekends: one day forward must still be the next date.
    for (const date of ['2026-03-08', '2026-03-29', '2026-10-25', '2026-11-01']) {
      expect(addDays(date, 1)).toBe(addDays(addDays(date, 2), -1));
      expect(dateRange(addDays(date, -3), addDays(date, 3))).toHaveLength(7);
    }
  });
});

describe('weekdayOf', () => {
  it('uses Date#getDay numbering on the local date', () => {
    expect(weekdayOf('2026-06-01')).toBe(1); // Monday
    expect(weekdayOf('2026-06-07')).toBe(0); // Sunday
    expect(weekdayOf('2026-06-06')).toBe(6); // Saturday
  });

  it('flips at local midnight: 23:59 Sunday vs 00:00 Monday', () => {
    expect(weekdayOf(localDateKey(new Date(2026, 5, 7, 23, 59, 59)))).toBe(0);
    expect(weekdayOf(localDateKey(new Date(2026, 5, 8, 0, 0, 0)))).toBe(1);
  });
});

describe('weekStartOf', () => {
  it('returns the Monday on or before the date', () => {
    expect(weekStartOf('2026-06-01')).toBe('2026-06-01'); // Monday itself
    expect(weekStartOf('2026-06-03')).toBe('2026-06-01');
    expect(weekStartOf('2026-06-07')).toBe('2026-06-01'); // Sunday belongs to the week before
    expect(weekStartOf('2026-06-08')).toBe('2026-06-08');
  });

  it('crosses month and year ends', () => {
    expect(weekStartOf('2026-07-02')).toBe('2026-06-29');
    expect(weekStartOf('2027-01-01')).toBe('2026-12-28');
  });

  it('resets at Monday 00:00 local', () => {
    expect(weekStartOf(localDateKey(new Date(2026, 5, 14, 23, 59)))).toBe('2026-06-08');
    expect(weekStartOf(localDateKey(new Date(2026, 5, 15, 0, 0)))).toBe('2026-06-15');
  });
});

describe('isTrainingDay', () => {
  it('follows the schedule (default Mon/Wed/Fri)', () => {
    const week = dateRange('2026-06-01', '2026-06-07');
    expect(week.map((d) => isTrainingDay(d, DEFAULT_TRAINING_DAYS))).toEqual([
      true, // Mon
      false,
      true, // Wed
      false,
      true, // Fri
      false,
      false, // Sun
    ]);
  });

  it('uses a custom schedule', () => {
    expect(isTrainingDay('2026-06-07', [0, 6])).toBe(true); // Sunday
    expect(isTrainingDay('2026-06-01', [0, 6])).toBe(false); // Monday
  });

  it('an empty schedule makes every day a rest day', () => {
    expect(dateRange('2026-06-01', '2026-06-07').some((d) => isTrainingDay(d, []))).toBe(false);
  });

  it('Sunday 23:59 -> Monday 00:00 local flips rest to training', () => {
    const sun = localDateKey(new Date(2026, 5, 7, 23, 59));
    const mon = localDateKey(new Date(2026, 5, 8, 0, 0));
    expect(isTrainingDay(sun, DEFAULT_TRAINING_DAYS)).toBe(false);
    expect(isTrainingDay(mon, DEFAULT_TRAINING_DAYS)).toBe(true);
  });
});

describe('dateRange', () => {
  it('is inclusive on both ends', () => {
    expect(dateRange('2026-06-29', '2026-07-02')).toEqual([
      '2026-06-29',
      '2026-06-30',
      '2026-07-01',
      '2026-07-02',
    ]);
  });

  it('single day and empty range', () => {
    expect(dateRange('2026-06-01', '2026-06-01')).toEqual(['2026-06-01']);
    expect(dateRange('2026-06-02', '2026-06-01')).toEqual([]);
  });

  it('covers the 30-day scenario month', () => {
    const june = dateRange('2026-06-01', '2026-06-30');
    expect(june).toHaveLength(30);
    expect(june[29]).toBe('2026-06-30');
  });
});
