import { TUNING, type Tuning } from '../../config/tuning';
import { localDateKey } from '../dates';
import { dateRange } from '../days';
import { completedQuests } from '../quests';
import { addFreeze, dayOutcome, initialStreakState, stepStreak, type StreakState } from '../streak';
import type { DayOutcome, DomainEvent, LocalDate } from '../types';

const N = TUNING.streakMinQuests;
const MAX = TUNING.freezes.maxHeld;
const withFreezes = (starting: number, maxHeld: number): Tuning => ({
  ...TUNING,
  freezes: { ...TUNING.freezes, starting, maxHeld },
});

/** Fold whole days (quests done per day, freezes gained during the day) through the streak rules. */
function run(
  days: readonly { done: number; buy?: number }[],
  tuning: Tuning = TUNING,
  lastIsOpen = false,
): { states: StreakState[]; outcomes: DayOutcome[]; milestones: (number | undefined)[] } {
  let s = initialStreakState(tuning);
  const states: StreakState[] = [];
  const outcomes: DayOutcome[] = [];
  const milestones: (number | undefined)[] = [];
  days.forEach((d, i) => {
    for (let b = 0; b < (d.buy ?? 0); b++) s = addFreeze(s, tuning) ?? s;
    const outcome = dayOutcome(d.done, s.freezes, lastIsOpen && i === days.length - 1, tuning);
    const step = stepStreak(s, outcome, tuning);
    s = step.state;
    states.push(s);
    outcomes.push(outcome);
    milestones.push(step.milestoneDays);
  });
  return { states, outcomes, milestones };
}

/** Timestamped events -> local dates via localDateKey, then per-day quests -> streak. */
function runTimed(timed: readonly { at: Date; event: (date: LocalDate) => DomainEvent }[], start: LocalDate, end: LocalDate) {
  const byDate = new Map<LocalDate, DomainEvent[]>();
  for (const t of timed) {
    const date = localDateKey(t.at);
    byDate.set(date, [...(byDate.get(date) ?? []), t.event(date)]);
  }
  return run(dateRange(start, end).map((date) => ({ done: completedQuests(byDate.get(date) ?? []).length })));
}

const QUESTS3 = ['water_2l', 'make_bed', 'gym_meme'];
const saved = (date: LocalDate): DomainEvent => ({ type: 'quest_set_saved', date, questIds: QUESTS3 });
const tap =
  (questId: string) =>
  (date: LocalDate): DomainEvent => ({ type: 'quest_completed', date, questId, via: 'tap' });

describe('initialStreakState', () => {
  it('starts at streak 0 with tuning.freezes.starting freezes', () => {
    expect(initialStreakState(TUNING)).toEqual({ streak: 0, freezes: TUNING.freezes.starting });
    expect(initialStreakState(withFreezes(1, 2))).toEqual({ streak: 0, freezes: 1 });
  });

  it('never starts above maxHeld', () => {
    expect(initialStreakState(withFreezes(5, 2)).freezes).toBe(2);
  });
});

describe('dayOutcome', () => {
  it('counts a day with at least N quests done', () => {
    expect(dayOutcome(N, 0, false, TUNING)).toBe('counted');
    expect(dayOutcome(N + 2, 0, false, TUNING)).toBe('counted');
    expect(dayOutcome(N, 1, false, TUNING)).toBe('counted'); // a freeze is not wasted on a counted day
  });

  it('misses a day with fewer than N quests and no freeze', () => {
    expect(dayOutcome(N - 1, 0, false, TUNING)).toBe('missed');
    expect(dayOutcome(0, 0, false, TUNING)).toBe('missed');
  });

  it('covers a short day when a freeze is held', () => {
    expect(dayOutcome(N - 1, 1, false, TUNING)).toBe('covered');
  });

  it('the open (latest) day: short -> open, >= N -> counted', () => {
    expect(dayOutcome(N - 1, 0, true, TUNING)).toBe('open');
    expect(dayOutcome(0, 2, true, TUNING)).toBe('open'); // no freeze used on the open day
    expect(dayOutcome(N, 0, true, TUNING)).toBe('counted');
  });

  it('follows tuning.streakMinQuests', () => {
    const n5: Tuning = { ...TUNING, streakMinQuests: 5 };
    expect(dayOutcome(4, 0, false, n5)).toBe('missed');
    expect(dayOutcome(5, 0, false, n5)).toBe('counted');
  });
});

describe('streak counting', () => {
  it('normal: consecutive counted days grow the streak, exposing the run length per day', () => {
    const { states } = run([{ done: 3 }, { done: 4 }, { done: 5 }]);
    expect(states.map((s) => s.streak)).toEqual([1, 2, 3]);
  });

  it('missed day with no freeze resets the streak to 0, then it grows again from 1', () => {
    const { states, outcomes } = run([{ done: 3 }, { done: 3 }, { done: 2 }, { done: 3 }]);
    expect(outcomes).toEqual(['counted', 'counted', 'missed', 'counted']);
    expect(states.map((s) => s.streak)).toEqual([1, 2, 0, 1]);
  });

  it('the open last day leaves the streak unchanged', () => {
    const { states } = run([{ done: 3 }, { done: 3 }, { done: 0 }], TUNING, true);
    expect(states.map((s) => s.streak)).toEqual([1, 2, 2]);
  });

  it('local midnight: quests at 23:59 count for that day, at 00:00 for the next', () => {
    // Day 1: set saved, 2 taps before midnight, the 3rd at 00:00 lands on day 2 -> day 1 missed.
    const late = runTimed(
      [
        { at: new Date(2026, 5, 1, 8, 0), event: saved },
        { at: new Date(2026, 5, 1, 9, 0), event: tap('water_2l') },
        { at: new Date(2026, 5, 1, 10, 0), event: tap('make_bed') },
        { at: new Date(2026, 5, 2, 0, 0), event: tap('gym_meme') },
      ],
      '2026-06-01',
      '2026-06-02',
    );
    expect(late.outcomes[0]).toBe('missed');
    expect(late.states[0].streak).toBe(0);
    // Same taps but the 3rd at 23:59 -> day 1 counted.
    const onTime = runTimed(
      [
        { at: new Date(2026, 5, 1, 8, 0), event: saved },
        { at: new Date(2026, 5, 1, 9, 0), event: tap('water_2l') },
        { at: new Date(2026, 5, 1, 10, 0), event: tap('make_bed') },
        { at: new Date(2026, 5, 1, 23, 59), event: tap('gym_meme') },
      ],
      '2026-06-01',
      '2026-06-02',
    );
    expect(onTime.outcomes[0]).toBe('counted');
    expect(onTime.states[0].streak).toBe(1);
  });

  it('streak milestones pay when the run reaches exactly 7, and again after a reset', () => {
    const seven = Array.from({ length: 7 }, () => ({ done: 3 }));
    const { states, milestones } = run([...seven, { done: 0 }, ...seven]);
    expect(states[6].streak).toBe(7);
    expect(milestones[6]).toBe(7);
    expect(milestones.filter((m) => m !== undefined)).toEqual([7, 7]);
    expect(milestones[14]).toBe(7);
  });

  it('milestone points come from tuning; none on non-milestone days', () => {
    const s6: StreakState = { streak: 6, freezes: 0 };
    expect(stepStreak(s6, 'counted', TUNING)).toEqual({
      state: { streak: 7, freezes: 0 },
      milestonePoints: 50,
      milestoneDays: 7,
    });
    expect(stepStreak({ streak: 29, freezes: 0 }, 'counted', TUNING).milestonePoints).toBe(150);
    expect(stepStreak({ streak: 99, freezes: 0 }, 'counted', TUNING).milestoneDays).toBe(100);
    const plain = stepStreak({ streak: 7, freezes: 0 }, 'counted', TUNING);
    expect(plain.milestonePoints).toBe(0);
    expect(plain.milestoneDays).toBeUndefined();
  });

  it('a streak held at 7 through a covered day does not pay the milestone again', () => {
    const r = stepStreak({ streak: 7, freezes: 1 }, 'covered', TUNING);
    expect(r).toEqual({ state: { streak: 7, freezes: 0 }, milestonePoints: 0 });
  });

  it('cap: no upper bound on the streak itself (counts past the last milestone)', () => {
    const { states } = run(Array.from({ length: 120 }, () => ({ done: 3 })));
    expect(states[119].streak).toBe(120);
  });
});

describe('freeze auto-use', () => {
  it('normal: a held freeze covers a missed day; streak neither grows nor resets', () => {
    const { states, outcomes } = run([{ done: 3 }, { done: 3, buy: 1 }, { done: 1 }, { done: 3 }]);
    expect(outcomes).toEqual(['counted', 'counted', 'covered', 'counted']);
    expect(states.map((s) => s.streak)).toEqual([1, 2, 2, 3]);
    expect(states.map((s) => s.freezes)).toEqual([0, 1, 0, 0]);
  });

  it('a freeze bought on the missed day itself covers it (held at the end of the day)', () => {
    const { outcomes, states } = run([{ done: 3 }, { done: 0, buy: 1 }]);
    expect(outcomes[1]).toBe('covered');
    expect(states[1]).toEqual({ streak: 1, freezes: 0 });
  });

  it('missed days beyond the held freezes reset: one freeze per missed day', () => {
    const { outcomes, states } = run([{ done: 3, buy: 1 }, { done: 0 }, { done: 0 }, { done: 3 }]);
    expect(outcomes).toEqual(['counted', 'covered', 'missed', 'counted']);
    expect(states.map((s) => s.streak)).toEqual([1, 1, 0, 1]);
  });

  it('a counted day or the open day does not use a freeze', () => {
    const { states } = run([{ done: 3, buy: 1 }, { done: 3 }, { done: 0 }], TUNING, true);
    expect(states.map((s) => s.freezes)).toEqual([1, 1, 1]);
  });

  it('local midnight: a missed day at the 23:59/00:00 boundary is covered by a held freeze', () => {
    const t = withFreezes(1, 2);
    let s = initialStreakState(t);
    // 2 taps on day 1 before midnight, 3rd at 00:00 (day 2): day 1 is short -> covered.
    const dayEvents = [
      { at: new Date(2026, 5, 1, 8, 0), event: saved },
      { at: new Date(2026, 5, 1, 9, 0), event: tap('water_2l') },
      { at: new Date(2026, 5, 1, 23, 59), event: tap('make_bed') },
      { at: new Date(2026, 5, 2, 0, 0), event: tap('gym_meme') },
    ].filter((e) => localDateKey(e.at) === '2026-06-01');
    const done = completedQuests(dayEvents.map((e) => e.event('2026-06-01'))).length;
    expect(done).toBe(2);
    const outcome = dayOutcome(done, s.freezes, false, t);
    expect(outcome).toBe('covered');
    s = stepStreak(s, outcome, t).state;
    expect(s).toEqual({ streak: 0, freezes: 0 });
  });

  it('covering with no freeze held is a caller bug and throws', () => {
    expect(() => stepStreak({ streak: 3, freezes: 0 }, 'covered', TUNING)).toThrow();
  });
});

describe('max freezes held', () => {
  it('normal: addFreeze adds one held freeze below the cap', () => {
    expect(addFreeze({ streak: 4, freezes: 0 }, TUNING)).toEqual({ streak: 4, freezes: 1 });
  });

  it('cap: at maxHeld addFreeze fails (null) and changes nothing', () => {
    expect(addFreeze({ streak: 4, freezes: MAX }, TUNING)).toBeNull();
    const { states } = run([{ done: 3, buy: MAX + 2 }]);
    expect(states[0].freezes).toBe(MAX);
  });

  it('follows tuning.freezes.maxHeld', () => {
    expect(addFreeze({ streak: 0, freezes: 2 }, withFreezes(0, 3))).toEqual({ streak: 0, freezes: 3 });
    expect(addFreeze({ streak: 0, freezes: 3 }, withFreezes(0, 3))).toBeNull();
  });

  it('missed days spend held freezes one each, and room to buy opens again', () => {
    const { states, outcomes } = run([{ done: 3, buy: MAX }, { done: 0 }, { done: 0 }, { done: 0 }]);
    expect(outcomes).toEqual(['counted', 'covered', 'covered', 'missed']);
    expect(states.map((s) => s.freezes)).toEqual([MAX, MAX - 1, 0, 0]);
    expect(addFreeze(states[1], TUNING)).toEqual({ streak: 1, freezes: MAX });
  });

  it('local midnight: a freeze bought at 00:00 is not held at the end of the previous day', () => {
    // Day 1 short; the buy is timestamped 00:00 on day 2, so day 1 has no freeze -> missed.
    const buyAt = new Date(2026, 5, 2, 0, 0);
    const buyDay = localDateKey(buyAt);
    const days = dateRange('2026-06-01', '2026-06-02').map((date) => ({ done: date === '2026-06-01' ? 1 : 3, buy: date === buyDay ? 1 : 0 }));
    const { outcomes, states } = run([{ done: 3 }, ...days]);
    expect(outcomes).toEqual(['counted', 'missed', 'counted']);
    expect(states[2]).toEqual({ streak: 1, freezes: 1 });
    // Bought at 23:59 on day 1 instead: held at the end of day 1 -> covered.
    const buyLate = localDateKey(new Date(2026, 5, 1, 23, 59));
    const days2 = dateRange('2026-06-01', '2026-06-02').map((date) => ({ done: date === '2026-06-01' ? 1 : 3, buy: date === buyLate ? 1 : 0 }));
    expect(run([{ done: 3 }, ...days2]).outcomes).toEqual(['counted', 'covered', 'counted']);
  });
});
