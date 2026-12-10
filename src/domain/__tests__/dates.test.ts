import { localDateKey } from '../dates';

describe('localDateKey', () => {
  it('formats a local date as YYYY-MM-DD with zero padding', () => {
    expect(localDateKey(new Date(2026, 0, 5, 12, 0))).toBe('2026-01-05');
  });

  it('stays on the same day at 23:59 local', () => {
    expect(localDateKey(new Date(2026, 2, 1, 23, 59, 59))).toBe('2026-03-01');
  });

  it('rolls to the next day at 00:01 local (local-midnight boundary)', () => {
    expect(localDateKey(new Date(2026, 2, 2, 0, 1))).toBe('2026-03-02');
  });

  it('treats exactly 00:00 local as the new day', () => {
    expect(localDateKey(new Date(2026, 2, 2, 0, 0, 0, 0))).toBe('2026-03-02');
  });

  it('rolls over month and year ends', () => {
    expect(localDateKey(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
    expect(localDateKey(new Date(2027, 0, 1, 0, 1))).toBe('2027-01-01');
  });
});
