import { TUNING } from '../../config/tuning';
import { localDateKey } from '../dates';
import { addDays } from '../days';
import { replay } from '../replay';
import type { DomainEvent, InitialState, LocalDate } from '../types';

const P = TUNING.points;
const PRICE = TUNING.freezes.price;

// 2026-06-01 is a Monday.
const MON = '2026-06-01';
const d = (n: number): LocalDate => addDays(MON, n - 1);
const init: InitialState = { trainingDays: [1, 3, 5], startDate: MON };

const qs = (date: LocalDate, questIds: string[]): DomainEvent => ({ type: 'quest_set_saved', date, questIds });
const tap = (date: LocalDate, questId: string): DomainEvent => ({ type: 'quest_completed', date, questId, via: 'tap' });
const buy = (date: LocalDate): DomainEvent => ({ type: 'freeze_bought', date });

/** Three quests, all done: 3 * quest + bonus, counts for the streak. */
const fullDay = (date: LocalDate): DomainEvent[] => [qs(date, ['a', 'b', 'c']), tap(date, 'a'), tap(date, 'b'), tap(date, 'c')];
const FULL = 3 * P.quest + P.allQuestsBonus;

describe('replay wiring', () => {
  it('empty event list: no days', () => {
    expect(replay([], init, TUNING)).toEqual({ days: [] });
  });

  it('events before startDate are ignored', () => {
    const r = replay([...fullDay(addDays(MON, -1)), ...fullDay(d(1))], init, TUNING);
    expect(r.days.map((x) => x.date)).toEqual([d(1)]);
    expect(r.days[0].balance).toBe(FULL);
  });

  it('a missed day with no events in the middle still gets a DayResult and resets the streak', () => {
    const r = replay([...fullDay(d(1)), ...fullDay(d(3))], init, TUNING);
    expect(r.days.map((x) => x.date)).toEqual([d(1), d(2), d(3)]);
    expect(r.days[1]).toEqual({ date: d(2), balance: FULL, streak: 0, freezes: 0, swoleLevel: 0, ledger: [] });
    expect(r.days[2].streak).toBe(1);
    expect(r.days[2].balance).toBe(2 * FULL);
  });

  it('the latest day is open: under N quests it is not missed yet', () => {
    const r = replay([...fullDay(d(1)), qs(d(2), ['a', 'b', 'c'])], init, TUNING);
    expect(r.days[1].streak).toBe(1);
  });

  it('local midnight: 23:59 and 00:00 local land on different days', () => {
    const late = localDateKey(new Date(2026, 5, 1, 23, 59));
    const early = localDateKey(new Date(2026, 5, 2, 0, 0));
    expect([late, early]).toEqual([d(1), d(2)]);
    const r = replay([...fullDay(late), ...fullDay(early)], init, TUNING);
    expect(r.days.map((x) => x.ledger.length)).toEqual([4, 4]);
    expect(r.days.map((x) => x.streak)).toEqual([1, 2]);
  });

  it('a freeze bought on the missed day covers it', () => {
    // Enough full days to afford the freeze, then a day with only the buy.
    const n = Math.ceil(PRICE / FULL) + 1; // index of the missed day
    const events: DomainEvent[] = [];
    for (let i = 1; i < n; i++) events.push(...fullDay(d(i)));
    const missed = d(n);
    events.push(buy(missed), ...fullDay(d(n + 1)));
    const r = replay(events, init, TUNING);
    const m = r.days[n - 1];
    expect(m.date).toBe(missed);
    expect(m.ledger).toEqual([{ date: missed, source: 'freeze_bought', points: -PRICE }]);
    expect(m.streak).toBe(n - 1); // covered: unchanged
    expect(m.freezes).toBe(0); // bought then used
    expect(r.days[n].streak).toBe(n);
  });

  it('a spend that cannot be paid changes nothing', () => {
    const r = replay([qs(d(1), ['a', 'b', 'c']), tap(d(1), 'a'), buy(d(1)), tap(d(1), 'b'), tap(d(1), 'c')], init, TUNING);
    const withoutBuy = replay(fullDay(d(1)), init, TUNING);
    expect(r).toEqual(withoutBuy);
    expect(r.days[0].freezes).toBe(0);
    expect(r.days[0].ledger.some((l) => l.source === 'freeze_bought')).toBe(false);
  });
});

// Multi-day rules through replay itself (not the test-only folds in ledger/streak/swole tests).
// Expected numbers are hand-computed from TUNING; the precondition test pins the values used.
const M7 = TUNING.streakMilestones.find((m) => m.days === 7);
const wo = (date: LocalDate): DomainEvent => ({ type: 'workout_finished', date, sets: [] });
const mission = (weekStart: LocalDate, missionId: string): DomainEvent => ({
  type: 'side_mission_assigned',
  weekStart,
  missionId,
});
const missionLines = (r: ReturnType<typeof replay>) => r.days.flatMap((x) => x.ledger.filter((l) => l.source === 'side_mission'));

describe('replay: TUNING values these tests hand-compute with', () => {
  it('are the frozen M1 values', () => {
    expect(M7?.points).toBe(50);
    expect(FULL).toBe(55);
    expect(P.workout).toBe(30);
    expect(P.sideMission).toBe(150);
    expect(TUNING.streakMinQuests).toBe(3);
    expect(TUNING.swole).toEqual({ xpPerCountedDay: 1, decayPerMissedDay: 3, thresholds: [3, 7, 14, 21], xpCap: 21 });
    expect(TUNING.sideMissions.find((m) => m.id === 'log_3_workouts')).toEqual({
      id: 'log_3_workouts',
      kind: 'workout_days',
      target: 3,
    });
  });
});

describe('replay: mid-week install and the side mission', () => {
  it('startDate Wednesday: the mission dated that Monday is kept and pays once on the completion day', () => {
    const wed = d(3);
    const r = replay(
      [mission(d(1), 'log_3_workouts'), wo(d(3)), wo(d(5)), wo(d(6))],
      { trainingDays: [1, 3, 5], startDate: wed },
      TUNING,
    );
    expect(r.days.map((x) => x.date)).toEqual([d(3), d(4), d(5), d(6)]);
    // Workout days Wed, Fri, Sat: the third (target 3) is Saturday d(6).
    expect(missionLines(r)).toEqual([{ date: d(6), source: 'side_mission', points: 150, ref: 'log_3_workouts' }]);
    // 30 Wed, 0 Thu, 30 Fri, 30 + 150 Sat.
    expect(r.days.map((x) => x.balance)).toEqual([30, 30, 60, 240]);
  });

  it('a mission for a week that ended before startDate is still ignored', () => {
    // Week of d(1) ends Sunday d(7); startDate is the next Monday d(8). No mission for d(8)'s week.
    const r = replay(
      [mission(d(1), 'log_3_workouts'), wo(d(8)), wo(d(9)), wo(d(10))],
      { trainingDays: [1, 3, 5], startDate: d(8) },
      TUNING,
    );
    expect(r.days.map((x) => x.date)).toEqual([d(8), d(9), d(10)]);
    expect(missionLines(r)).toEqual([]);
    expect(r.days[2].balance).toBe(90);
  });
});

describe('replay: multi-day rules', () => {
  it('streak milestone 7 pays, then pays again after a reset', () => {
    const events: DomainEvent[] = [];
    for (let i = 1; i <= 7; i++) events.push(...fullDay(d(i)));
    // d(8): nothing logged -> missed, streak 0.
    for (let i = 9; i <= 15; i++) events.push(...fullDay(d(i)));
    const r = replay(events, init, TUNING);
    expect(r.days).toHaveLength(15);
    const milestones = r.days.flatMap((x) => x.ledger.filter((l) => l.source === 'streak_milestone'));
    expect(milestones).toEqual([
      { date: d(7), source: 'streak_milestone', points: 50, ref: '7' },
      { date: d(15), source: 'streak_milestone', points: 50, ref: '7' },
    ]);
    expect(r.days.map((x) => x.streak)).toEqual([1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7]);
    expect(r.days[6].balance).toBe(7 * 55 + 50); // 435
    expect(r.days[7].balance).toBe(435);
    expect(r.days[14].balance).toBe(14 * 55 + 2 * 50); // 870
  });

  it('swole decay over missed days hits floor 0, then climbs again', () => {
    // xp: d1..d4 counted 1,2,3,4; d5..d7 missed 4-3=1, max(0,1-3)=0, 0; d8..d10 counted 1,2,3.
    // Without the floor d10 would be -2 (level 0). Levels: >= 3 -> 1.
    const events = [...fullDay(d(1)), ...fullDay(d(2)), ...fullDay(d(3)), ...fullDay(d(4)), ...fullDay(d(8)), ...fullDay(d(9)), ...fullDay(d(10))];
    const r = replay(events, init, TUNING);
    expect(r.days.map((x) => x.swoleLevel)).toEqual([0, 0, 1, 1, 0, 0, 0, 0, 0, 1]);
  });

  it('workouts at 23:59 and 00:00 local both pay; two on the same day pay once', () => {
    const late = localDateKey(new Date(2026, 5, 1, 23, 59));
    const early = localDateKey(new Date(2026, 5, 2, 0, 0));
    const r = replay([wo(late), wo(early), wo(early)], init, TUNING);
    expect(r.days.map((x) => x.date)).toEqual([d(1), d(2)]);
    expect(r.days.map((x) => x.ledger)).toEqual([
      [{ date: d(1), source: 'workout', points: 30 }],
      [{ date: d(2), source: 'workout', points: 30 }],
    ]);
    expect(r.days.map((x) => x.balance)).toEqual([30, 60]);
  });

  it('side mission facts reset at Monday 00:00 local; Sunday 23:59 counts for the old week', () => {
    const sun = localDateKey(new Date(2026, 5, 7, 23, 59));
    const mon = localDateKey(new Date(2026, 5, 8, 0, 0));
    expect([sun, mon]).toEqual([d(7), d(8)]);
    const r = replay(
      [
        mission(d(1), 'log_3_workouts'),
        wo(d(5)),
        wo(d(6)),
        wo(sun), // third workout day of week 1: pays d(7)
        mission(d(8), 'log_3_workouts'),
        wo(mon), // week 2 starts from 0: 1
        wo(d(9)), // 2 (would pay here if week 1 carried over)
        wo(d(10)), // 3: pays d(10)
      ],
      init,
      TUNING,
    );
    expect(missionLines(r)).toEqual([
      { date: d(7), source: 'side_mission', points: 150, ref: 'log_3_workouts' },
      { date: d(10), source: 'side_mission', points: 150, ref: 'log_3_workouts' },
    ]);
  });
});

describe('replay: `through` (replay up to today, M4)', () => {
  it('extends the replay to `through`: the event-less days after the latest event close as missed', () => {
    const events = [...fullDay(d(1)), ...fullDay(d(2))];
    const r = replay(events, init, TUNING, d(5));
    expect(r.days.map((x) => x.date)).toEqual([d(1), d(2), d(3), d(4), d(5)]);
    // d(2) is no longer the open day; d(3) and d(4) are missed, d(5) is open.
    expect(r.days.map((x) => x.streak)).toEqual([1, 2, 0, 0, 0]);
    expect(r.days[4].ledger).toEqual([]);
  });

  it('without `through` (or with one not after the latest event) the result is unchanged', () => {
    const events = [...fullDay(d(1)), qs(d(2), ['a', 'b', 'c'])];
    const plain = replay(events, init, TUNING);
    expect(replay(events, init, TUNING, d(2))).toEqual(plain);
    expect(replay(events, init, TUNING, d(1))).toEqual(plain);
    expect(replay(events, init, TUNING, addDays(MON, -3))).toEqual(plain);
  });

  it('adds no ledger lines: every line and the final balance match the plain replay', () => {
    const events = [...fullDay(d(1)), buy(d(1)), ...fullDay(d(2))];
    const plain = replay(events, init, TUNING);
    const through = replay(events, init, TUNING, d(6));
    expect(through.days.flatMap((x) => x.ledger)).toEqual(plain.days.flatMap((x) => x.ledger));
    expect(through.days[through.days.length - 1].balance).toBe(plain.days[plain.days.length - 1].balance);
  });

  it('a freeze held covers the first event-less day before `through`', () => {
    // 2 full days (110 points), buy a freeze on d(2) (-100), then nothing until d(4).
    const events = [...fullDay(d(1)), ...fullDay(d(2)), buy(d(2))];
    const r = replay(events, init, TUNING, d(4));
    expect(r.days.map((x) => [x.streak, x.freezes])).toEqual([
      [1, 0],
      [2, 1],
      [2, 0], // d(3) covered by the freeze
      [2, 0], // d(4) open
    ]);
  });

  it('no events but a `through`: start .. through, all closed days missed', () => {
    const r = replay([], init, TUNING, d(3));
    expect(r.days.map((x) => x.date)).toEqual([d(1), d(2), d(3)]);
    expect(r.days.every((x) => x.balance === 0 && x.streak === 0)).toBe(true);
  });

  it('local midnight: `through` from 23:59:59.999 keeps the day open, from 00:00 the next day closes it', () => {
    const events = [...fullDay(d(1)), qs(d(2), ['a', 'b', 'c'])];
    const late = localDateKey(new Date(2026, 5, 2, 23, 59, 59, 999));
    const midnight = localDateKey(new Date(2026, 5, 3, 0, 0, 0, 0));
    expect(replay(events, init, TUNING, late).days.map((x) => x.streak)).toEqual([1, 1]);
    expect(replay(events, init, TUNING, midnight).days.map((x) => x.streak)).toEqual([1, 0, 0]);
  });
});
