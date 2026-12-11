import { PR_MIN_E1RM_GAIN_KG, TUNING, type Tuning } from '../../config/tuning';
import { localDateKey } from '../dates';
import { capPRAwards, dayPRs, detectPRs, epley1RM, type ExerciseBests } from '../prs';
import type { WorkoutSet } from '../types';
import { formatWeight, parseWeightEntry } from '../units';

const set = (exerciseId: string, weightKg: number, reps: number): WorkoutSet => ({ exerciseId, weightKg, reps });
const withCap = (prAwardsPerDay: number): Tuning => ({ ...TUNING, prAwardsPerDay });

describe('epley1RM', () => {
  it('is weight * (1 + reps / 30)', () => {
    expect(epley1RM(60, 5)).toBeCloseTo(70, 9);
    expect(epley1RM(62.5, 5)).toBeCloseTo(72.917, 3);
    expect(epley1RM(65, 3)).toBeCloseTo(71.5, 9);
    expect(epley1RM(60, 8)).toBeCloseTo(76, 9);
    expect(epley1RM(100, 5)).toBeCloseTo(116.667, 3);
  });

  it('has no special case for 1 rep', () => {
    expect(epley1RM(100, 1)).toBeCloseTo(100 * (31 / 30), 9);
  });
});

describe('detectPRs: baseline', () => {
  it('the first session of an exercise is a baseline, never a PR', () => {
    const r = detectPRs({}, [set('bench', 60, 5), set('squat', 80, 5)]);
    expect(r.prs).toEqual([]);
    expect(r.bests.bench).toBeCloseTo(70, 9);
    expect(r.bests.squat).toBeCloseTo(93.333, 3);
  });

  it('a new exercise in a later session is a baseline even when other exercises PR', () => {
    const r = detectPRs({ bench: 70 }, [set('bench', 60, 8), set('deadlift', 300, 5)]);
    expect(r.prs).toEqual(['bench']);
    expect(r.bests.deadlift).toBeCloseTo(350, 9);
  });

  it('a baseline of 0 (bodyweight logged as 0 kg) is still a baseline; a later 0 is no PR', () => {
    const first = detectPRs({}, [set('pullup', 0, 10)]);
    expect(first.prs).toEqual([]);
    expect(detectPRs(first.bests, [set('pullup', 0, 12)]).prs).toEqual([]);
  });
});

describe('detectPRs: detection', () => {
  it('strictly greater e1RM than the earlier best is a PR', () => {
    expect(detectPRs({ bench: 70 }, [set('bench', 62.5, 5)]).prs).toEqual(['bench']);
  });

  it('equal to the earlier best is not a PR', () => {
    const earlier = detectPRs({}, [set('bench', 60, 5)]).bests;
    expect(detectPRs(earlier, [set('bench', 60, 5)]).prs).toEqual([]);
  });

  it('a mathematically equal e1RM from a different set is not a PR (no float noise)', () => {
    // 52.5 x 10 = 52.5 * 40/30 = 70 = 60 x 5.
    const earlier = detectPRs({}, [set('bench', 60, 5)]).bests;
    expect(detectPRs(earlier, [set('bench', 52.5, 10)]).prs).toEqual([]);
    const other = detectPRs({}, [set('bench', 52.5, 10)]).bests;
    expect(detectPRs(other, [set('bench', 60, 5)]).prs).toEqual([]);
  });

  it('uses e1RM, not raw weight: lighter weight with more reps can PR', () => {
    expect(detectPRs({ bench: 72.917 }, [set('bench', 60, 8)]).prs).toEqual(['bench']);
  });

  it('lower than the earlier best is not a PR and does not lower the best', () => {
    const r = detectPRs({ bench: 76 }, [set('bench', 60, 5)]);
    expect(r.prs).toEqual([]);
    expect(r.bests.bench).toBe(76);
  });

  it('lists PRs in order of first appearance in the sets', () => {
    const r = detectPRs({ bench: 1, squat: 1, row: 1 }, [
      set('squat', 50, 5),
      set('row', 50, 5),
      set('squat', 60, 5),
      set('bench', 50, 5),
    ]);
    expect(r.prs).toEqual(['squat', 'row', 'bench']);
  });

  it('ignores sets with fewer than 1 rep, negative or non-finite numbers (no fake PRs)', () => {
    const r = detectPRs({ bench: 70 }, [
      set('bench', 200, 0),
      set('bench', -500, 5),
      set('bench', Number.NaN, 5),
      set('bench', Number.POSITIVE_INFINITY, 5),
      set('bench', 60, -3),
    ]);
    expect(r.prs).toEqual([]);
    expect(r.bests).toEqual({ bench: 70 });
    // An exercise with only invalid sets is not in the session: no baseline set.
    expect(detectPRs({}, [set('squat', 100, 0)]).bests).toEqual({});
  });

  it('does not mutate the earlier bests', () => {
    const earlier: ExerciseBests = Object.freeze({ bench: 70 });
    const r = detectPRs(earlier, [set('bench', 80, 5)]);
    expect(earlier).toEqual({ bench: 70 });
    expect(r.bests.bench).toBeCloseTo(93.333, 3);
  });

  it('no sets (no activity) -> no PRs, bests unchanged', () => {
    const r = detectPRs({ bench: 70 }, []);
    expect(r.prs).toEqual([]);
    expect(r.bests).toEqual({ bench: 70 });
  });
});

describe('detectPRs: at most one PR per exercise per session', () => {
  it('compares the session best with earlier sessions, not a running best within the session', () => {
    // Scenario day 10: 70.000, 72.917, 71.500 vs earlier 70.000. A running best would count
    // 62.5x5 as a PR and then also compare 65x3 against it; the rule gives exactly one PR.
    const r = detectPRs({ bench: epley1RM(60, 5), squat: epley1RM(80, 5) }, [
      set('bench', 60, 5),
      set('bench', 62.5, 5),
      set('bench', 65, 3),
      set('squat', 80, 5),
    ]);
    expect(r.prs).toEqual(['bench']);
    expect(r.bests.bench).toBeCloseTo(72.917, 3);
  });

  it('several rising sets of one exercise still give one PR', () => {
    const r = detectPRs({ bench: 70 }, [set('bench', 62.5, 5), set('bench', 65, 5), set('bench', 70, 5)]);
    expect(r.prs).toEqual(['bench']);
    expect(r.bests.bench).toBeCloseTo(81.667, 3);
  });

  it('within a first session, rising sets are all baseline: no PR', () => {
    expect(detectPRs({}, [set('bench', 60, 5), set('bench', 70, 5), set('bench', 80, 5)]).prs).toEqual([]);
  });
});

describe('capPRAwards: daily cap', () => {
  it('awards the first tuning.prAwardsPerDay PRs of the day, in order', () => {
    expect(capPRAwards(['a', 'b', 'c', 'd', 'e'], TUNING)).toEqual(['a', 'b', 'c']);
    expect(capPRAwards(['a', 'b'], TUNING)).toEqual(['a', 'b']);
    expect(capPRAwards([], TUNING)).toEqual([]);
  });

  it('follows the tuning value, including 0', () => {
    expect(capPRAwards(['a', 'b', 'c'], withCap(1))).toEqual(['a']);
    expect(capPRAwards(['a', 'b', 'c'], withCap(0))).toEqual([]);
  });
});

describe('dayPRs: one day of sessions', () => {
  it('chains sessions in order: a second session the same day compares with the first', () => {
    const r = dayPRs({ bench: 70 }, [[set('bench', 62.5, 5)], [set('bench', 65, 5)]], TUNING);
    expect(r.detected).toEqual(['bench', 'bench']);
    expect(r.awarded).toEqual(['bench', 'bench']);
    expect(r.bests.bench).toBeCloseTo(75.833, 3);
  });

  it('first session of the day is a baseline for a later session the same day', () => {
    const r = dayPRs({}, [[set('bench', 60, 5)], [set('bench', 62.5, 5)]], TUNING);
    expect(r.detected).toEqual(['bench']);
  });

  it('caps awards at tuning.prAwardsPerDay; detected counts all; bests update past the cap', () => {
    const earlier = { a: 1, b: 1, c: 1, d: 1, e: 1 };
    const r = dayPRs(
      earlier,
      [
        [set('a', 10, 1), set('b', 10, 1)],
        [set('c', 10, 1), set('d', 10, 1), set('e', 10, 1)],
      ],
      TUNING,
    );
    expect(r.detected).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(r.awarded).toEqual(['a', 'b', 'c']);
    for (const id of ['a', 'b', 'c', 'd', 'e']) expect(r.bests[id]).toBeCloseTo(10 * (31 / 30), 9);
  });

  it('exactly at the cap: all awarded', () => {
    const r = dayPRs({ a: 1, b: 1, c: 1 }, [[set('a', 10, 1), set('b', 10, 1), set('c', 10, 1)]], TUNING);
    expect(r.awarded).toEqual(['a', 'b', 'c']);
  });

  it('no workouts that day (missed day) -> nothing detected, bests unchanged', () => {
    const r = dayPRs({ bench: 70 }, [], TUNING);
    expect(r).toEqual({ detected: [], awarded: [], bests: { bench: 70 } });
  });

  it('the cap resets at local midnight: 23:59 and 00:00 are different days', () => {
    const late = localDateKey(new Date(2026, 5, 7, 23, 59, 59));
    const early = localDateKey(new Date(2026, 5, 8, 0, 0, 0));
    expect(late).not.toBe(early);
    // Replay groups sessions by local date and calls dayPRs once per date.
    const sessionsByDate: Record<string, WorkoutSet[][]> = {
      [late]: [[set('a', 10, 1), set('b', 10, 1), set('c', 10, 1), set('d', 10, 1)]],
      [early]: [[set('a', 20, 1), set('b', 20, 1), set('c', 20, 1), set('d', 20, 1)]],
    };
    let bests: ExerciseBests = { a: 1, b: 1, c: 1, d: 1 };
    const awardedPerDay: number[] = [];
    for (const date of [late, early]) {
      const r = dayPRs(bests, sessionsByDate[date], TUNING);
      awardedPerDay.push(r.awarded.length);
      bests = r.bests;
    }
    expect(awardedPerDay).toEqual([3, 3]);
  });

  it('scenario day 26: bench + squat PR, deadlift baseline, 2 awards', () => {
    const r = dayPRs(
      { bench: epley1RM(62.5, 5), squat: epley1RM(80, 5) },
      [[set('bench', 60, 8), set('squat', 80, 5), set('squat', 85, 5), set('deadlift', 100, 5)]],
      TUNING,
    );
    expect(r.detected).toEqual(['bench', 'squat']);
    expect(r.awarded).toEqual(['bench', 'squat']);
    expect(r.bests.deadlift).toBeCloseTo(116.667, 3);
  });
});

describe('detectPRs: lb display rounding is never a PR', () => {
  it('100 kg x5, then 220.5 lb x5 (how 100 kg displays in lb) is not a PR', () => {
    const lbKg = parseWeightEntry('220.5', 'lb') as number;
    expect(lbKg).toBeGreaterThan(100); // ~100.017 kg: the drift this guards against
    const earlier = detectPRs({}, [set('bench', 100, 5)]).bests;
    expect(detectPRs(earlier, [set('bench', lbKg, 5)]).prs).toEqual([]);
  });

  it('any lb-entered set that displays the same in lb as the earlier kg set is not a PR', () => {
    for (let kg = 20; kg <= 300; kg += 1.25) {
      for (const reps of [1, 5, 10, 20, 30]) {
        const earlier = detectPRs({}, [set('bench', kg, reps)]).bests;
        const reTyped = parseWeightEntry(formatWeight(kg, 'lb'), 'lb') as number;
        expect(detectPRs(earlier, [set('bench', reTyped, reps)]).prs).toEqual([]);
      }
    }
  });

  it('a real small improvement still is a PR: +1.25 kg, +0.5 kg, +1 lb, one more rep', () => {
    const earlier = detectPRs({}, [set('bench', 100, 5)]).bests;
    expect(detectPRs(earlier, [set('bench', 101.25, 5)]).prs).toEqual(['bench']);
    expect(detectPRs(earlier, [set('bench', 100.5, 5)]).prs).toEqual(['bench']);
    expect(detectPRs(earlier, [set('bench', parseWeightEntry('221.5', 'lb') as number, 5)]).prs).toEqual(['bench']);
    expect(detectPRs(earlier, [set('bench', 100, 6)]).prs).toEqual(['bench']);
  });

  it('the minimum gain is the tuning value', () => {
    expect(PR_MIN_E1RM_GAIN_KG).toBeGreaterThan(0.05 * (1 / 2.20462) * 2); // lb drift at 30 reps
    const earlier = { bench: 100 }; // e1RM 100; a 1-rep set of w has e1RM w * 31/30
    const oneRepFor = (e1RM: number) => set('bench', (e1RM * 30) / 31, 1);
    expect(detectPRs(earlier, [oneRepFor(100 + PR_MIN_E1RM_GAIN_KG * 0.9)]).prs).toEqual([]);
    expect(detectPRs(earlier, [oneRepFor(100 + PR_MIN_E1RM_GAIN_KG * 1.1)]).prs).toEqual(['bench']);
  });
});
