import { DEFAULT_TRAINING_DAYS } from '../tuning';

describe('tuning', () => {
  it('defaults training days to Mon/Wed/Fri (JS getDay numbering)', () => {
    expect([...DEFAULT_TRAINING_DAYS]).toEqual([1, 3, 5]);
  });
});
