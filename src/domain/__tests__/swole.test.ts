import { TUNING, type Tuning } from '../../config/tuning';
import { localDateKey } from '../dates';
import { dateRange } from '../days';
import { completedQuests } from '../quests';
import { dayOutcome } from '../streak';
import { stepSwoleXp, swoleLevel } from '../swole';
import type { DayOutcome, DomainEvent, LocalDate } from '../types';

const { xpPerCountedDay, decayPerMissedDay, xpCap } = TUNING.swole;

const fold = (outcomes: readonly DayOutcome[], tuning: Tuning = TUNING, start = 0): number[] => {
  let xp = start;
  return outcomes.map((o) => (xp = stepSwoleXp(xp, o, tuning)));
};
const counted = (n: number): DayOutcome[] => Array.from({ length: n }, () => 'counted');

describe('swole level (thresholds)', () => {
  it('normal: level = number of thresholds reached, [3, 7, 14, 21] with TUNING', () => {
    expect([0, 2, 3, 6, 7, 13, 14, 20, 21].map((xp) => swoleLevel(xp, TUNING))).toEqual([
      0, 0, 1, 1, 2, 2, 3, 3, 4,
    ]);
  });

  it('cap: level never exceeds 4, even past the last threshold', () => {
    expect(swoleLevel(21, TUNING)).toBe(4);
    expect(swoleLevel(1000, TUNING)).toBe(4);
  });

  it('follows tuning.swole.thresholds', () => {
    const t: Tuning = { ...TUNING, swole: { ...TUNING.swole, thresholds: [1, 2, 3, 4] } };
    expect(swoleLevel(2, t)).toBe(2);
  });

  it('local midnight: the 3rd quest at 23:59 vs 00:00 decides whether day 1 reaches level 1 on day 3', () => {
    // Days 1-3 each need 3 quests for xp 3 (level 1). The 3rd tap of day 1 at 00:00 belongs to day 2.
    const qs = ['water_2l', 'make_bed', 'gym_meme'];
    const levelOnDay3 = (thirdTapOfDay1: Date): number => {
      const timed: { at: Date; make: (d: LocalDate) => DomainEvent }[] = [];
      for (const dd of [1, 2, 3]) {
        timed.push({ at: new Date(2026, 5, dd, 7, 0), make: (date) => ({ type: 'quest_set_saved', date, questIds: qs }) });
        qs.forEach((q, i) => {
          const at = dd === 1 && i === 2 ? thirdTapOfDay1 : new Date(2026, 5, dd, 9 + i, 0);
          timed.push({ at, make: (date) => ({ type: 'quest_completed', date, questId: q, via: 'tap' }) });
        });
      }
      timed.sort((a, b) => a.at.getTime() - b.at.getTime());
      let xp = 0;
      for (const date of dateRange('2026-06-01', '2026-06-03')) {
        const evs = timed.filter((t) => localDateKey(t.at) === date).map((t) => t.make(date));
        xp = stepSwoleXp(xp, dayOutcome(completedQuests(evs).length, 0, false, TUNING), TUNING);
      }
      return swoleLevel(xp, TUNING);
    };
    expect(levelOnDay3(new Date(2026, 5, 1, 23, 59))).toBe(1); // xp 3
    expect(levelOnDay3(new Date(2026, 5, 2, 0, 0))).toBe(0); // day 1 missed: 0 -> 0, then 1, 2
  });
});

describe('swole xp gain', () => {
  it('normal: +xpPerCountedDay per counted day', () => {
    expect(fold(counted(3))).toEqual([1, 2, 3].map((n) => n * xpPerCountedDay));
  });

  it('cap: xp never exceeds xpCap (level 4 holds at the top)', () => {
    const xs = fold(counted(xpCap + 10));
    expect(Math.max(...xs)).toBe(xpCap);
    expect(xs[xs.length - 1]).toBe(xpCap);
    expect(swoleLevel(xs[xs.length - 1], TUNING)).toBe(4);
  });

  it('covered and open days leave xp unchanged', () => {
    expect(stepSwoleXp(9, 'covered', TUNING)).toBe(9);
    expect(stepSwoleXp(9, 'open', TUNING)).toBe(9);
  });
});

describe('swole decay', () => {
  it('normal: an uncovered missed day loses decayPerMissedDay', () => {
    expect(stepSwoleXp(7, 'missed', TUNING)).toBe(7 - decayPerMissedDay);
  });

  it('missed day: one decay per missed day; a level drops (scenario day 8: 7 -> 4, level 2 -> 1)', () => {
    const xs = fold([...counted(7), 'missed']);
    expect(xs[6]).toBe(7);
    expect(swoleLevel(xs[6], TUNING)).toBe(2);
    expect(xs[7]).toBe(4);
    expect(swoleLevel(xs[7], TUNING)).toBe(1);
  });

  it('decay at the cap bites immediately (xpCap 21 -> 18 = level 3)', () => {
    const x = stepSwoleXp(xpCap, 'missed', TUNING);
    expect(x).toBe(xpCap - decayPerMissedDay);
    expect(swoleLevel(x, TUNING)).toBe(3);
  });

  it('follows tuning.swole.decayPerMissedDay', () => {
    const t: Tuning = { ...TUNING, swole: { ...TUNING.swole, decayPerMissedDay: 5 } };
    expect(stepSwoleXp(10, 'missed', t)).toBe(5);
  });
});

describe('swole floor 0', () => {
  it('cap: xp never goes below 0 (scenario days 13-15: 8 -> 5 -> 2 -> 0, not -1)', () => {
    expect(fold(['missed', 'missed', 'missed'], TUNING, 8)).toEqual([5, 2, 0]);
    expect(swoleLevel(0, TUNING)).toBe(0);
  });

  it('missed days at 0 stay at 0, and recovery starts from 0', () => {
    expect(fold(['missed', 'missed', 'counted'])).toEqual([0, 0, xpPerCountedDay]);
  });

  it('local midnight: the floor applies per local day, a late tap rolling over does not save the day', () => {
    // xp 2; day 1 has only 2 quests before midnight (3rd at 00:00 next day) -> missed -> floor 0.
    const outcome = dayOutcome(2, 0, false, TUNING);
    expect(outcome).toBe('missed');
    expect(stepSwoleXp(2, outcome, TUNING)).toBe(0);
  });
});
