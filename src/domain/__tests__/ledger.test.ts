import { TUNING, type Tuning } from '../../config/tuning';
import { localDateKey } from '../dates';
import { addDays, weekStartOf } from '../days';
import {
  balanceOf,
  dayLedger,
  earn,
  emptyLedger,
  milestoneLine,
  spend,
  trySpend,
  type DayLedgerResult,
  type LedgerState,
} from '../ledger';
import type { ExerciseBests } from '../prs';
import type { MissionDayFacts } from '../sideMission';
import { completedQuests } from '../quests';
import { dayOutcome, initialStreakState, stepStreak, type StreakState } from '../streak';
import type { DomainEvent, LedgerLine, LedgerSource, LocalDate, SideMissionAssignedEvent, WorkoutSet } from '../types';

const P = TUNING.points;
const PRICE = TUNING.freezes.price;
const MAX = TUNING.freezes.maxHeld;

// 2026-06-01 is a Monday.
const MON = '2026-06-01';
const d = (n: number): LocalDate => addDays(MON, n - 1);

const qs = (date: LocalDate, questIds: string[]): DomainEvent => ({ type: 'quest_set_saved', date, questIds });
const tap = (date: LocalDate, questId: string): DomainEvent => ({ type: 'quest_completed', date, questId, via: 'tap' });
const wo = (date: LocalDate, sets: WorkoutSet[] = []): DomainEvent => ({ type: 'workout_finished', date, sets });
const protein = (date: LocalDate): DomainEvent => ({ type: 'protein_target_reached', date });
const buy = (date: LocalDate): DomainEvent => ({ type: 'freeze_bought', date });
const mission = (weekStart: LocalDate, missionId: string): SideMissionAssignedEvent => ({
  type: 'side_mission_assigned',
  weekStart,
  missionId,
});
const set = (exerciseId: string, weightKg: number, reps: number): WorkoutSet => ({ exerciseId, weightKg, reps });

const bySource = (lines: readonly LedgerLine[], source: LedgerSource): LedgerLine[] =>
  lines.filter((l) => l.source === source);
const shape = (lines: readonly LedgerLine[]) => lines.map((l) => [l.source, l.points, l.ref]);

/** One day in isolation. */
function day(
  date: LocalDate,
  events: DomainEvent[],
  opts: {
    balance?: number;
    streak?: StreakState;
    bests?: ExerciseBests;
    mission?: { assigned: SideMissionAssignedEvent; earlierDays: MissionDayFacts[] };
    tuning?: Tuning;
  } = {},
): DayLedgerResult {
  return dayLedger(
    {
      date,
      dayEvents: events,
      openingBalance: opts.balance ?? 0,
      streak: opts.streak ?? initialStreakState(opts.tuning ?? TUNING),
      bests: opts.bests ?? {},
      mission: opts.mission,
    },
    opts.tuning ?? TUNING,
  );
}

/**
 * Test-only multi-day fold (the real one is replay, chunk 6): group by date, run dayLedger per
 * date, then streak + milestone. The last day is open.
 */
function run(events: DomainEvent[], start: LocalDate, end: LocalDate, tuning: Tuning = TUNING) {
  const dateOf = (e: DomainEvent): LocalDate => (e.type === 'side_mission_assigned' ? e.weekStart : e.date);
  let balance = 0;
  const all: LedgerLine[] = [];
  let streak = initialStreakState(tuning);
  let bests: ExerciseBests = {};
  let facts: MissionDayFacts[] = [];
  const days: { date: LocalDate; lines: readonly LedgerLine[]; balance: number; streak: number; freezes: number }[] = [];
  for (let date = start; date <= end; date = addDays(date, 1)) {
    const dayEvents = events.filter((e) => dateOf(e) === date);
    const ws = weekStartOf(date);
    if (ws === date) facts = [];
    const assigned = events.find(
      (e): e is SideMissionAssignedEvent => e.type === 'side_mission_assigned' && e.weekStart === ws,
    );
    const r = dayLedger(
      {
        date,
        dayEvents,
        openingBalance: balance,
        streak,
        bests,
        mission: assigned ? { assigned, earlierDays: facts } : undefined,
      },
      tuning,
    );
    facts = [...facts, r.missionFacts];
    bests = r.bests;
    const outcome = dayOutcome(completedQuests(dayEvents).length, r.streak.freezes, date === end, tuning);
    const step = stepStreak(r.streak, outcome, tuning);
    streak = step.state;
    let dayL: LedgerState = r.ledger;
    const m = milestoneLine(date, step);
    if (m) dayL = earn(dayL, m);
    balance = dayL.balance;
    all.push(...dayL.lines);
    days.push({
      date,
      lines: dayL.lines,
      balance,
      streak: streak.streak,
      freezes: streak.freezes,
    });
  }
  return { days, ledger: { lines: all, balance } };
}

/** A day with three quests, all done by taps. */
const fullDay = (date: LocalDate): DomainEvent[] => [
  qs(date, ['a', 'b', 'c']),
  tap(date, 'a'),
  tap(date, 'b'),
  tap(date, 'c'),
];

describe('balanceOf / trySpend', () => {
  it('balance is the sum of the lines; empty ledger is 0', () => {
    expect(balanceOf([])).toBe(0);
    expect(
      balanceOf([
        { date: MON, source: 'quest', points: 10, ref: 'a' },
        { date: MON, source: 'workout', points: 30 },
        { date: MON, source: 'freeze_bought', points: -25 },
      ]),
    ).toBe(15);
  });

  it('trySpend: exact balance succeeds to 0, short by 1 fails', () => {
    expect(trySpend(100, 100)).toBe(0);
    expect(trySpend(150, 100)).toBe(50);
    expect(trySpend(99, 100)).toBeNull();
    expect(trySpend(0, 1)).toBeNull();
  });

  it('trySpend rejects a non-positive or non-integer price as a programming error', () => {
    expect(() => trySpend(100, 0)).toThrow();
    expect(() => trySpend(100, -5)).toThrow();
    expect(() => trySpend(100, 1.5)).toThrow();
  });
});

describe('earn / spend (generic, for freezes now and oath purchases in M5)', () => {
  it('earn appends the line and adds its points', () => {
    const l = earn(emptyLedger(), { date: MON, source: 'quest', points: 10, ref: 'a' });
    expect(l.balance).toBe(10);
    expect(l.lines).toHaveLength(1);
  });

  it('earn refuses a non-positive line (earns are never negative)', () => {
    expect(() => earn(emptyLedger(), { date: MON, source: 'quest', points: -10 })).toThrow();
    expect(() => earn(emptyLedger(), { date: MON, source: 'freeze_bought', points: 0 })).toThrow();
  });

  it('spend success: one negative line, balance drops by the price passed in', () => {
    const start = earn(emptyLedger(), { date: MON, source: 'workout', points: 300 });
    const after = spend(start, MON, 'freeze_bought', 120);
    expect(after).not.toBeNull();
    expect(after!.balance).toBe(180);
    expect(after!.lines[after!.lines.length - 1]).toEqual({ date: MON, source: 'freeze_bought', points: -120 });
    expect(balanceOf(after!.lines)).toBe(after!.balance);
  });

  it('spend failure: insufficient balance returns null and leaves the input unchanged', () => {
    const start = earn(emptyLedger(), { date: MON, source: 'workout', points: 30 });
    const snapshot = JSON.stringify(start);
    expect(spend(start, MON, 'freeze_bought', 31)).toBeNull();
    expect(JSON.stringify(start)).toBe(snapshot);
  });

  it('spend carries a ref when given (e.g. an oath id in M5)', () => {
    const start = earn(emptyLedger(), { date: MON, source: 'workout', points: 30 });
    expect(spend(start, MON, 'freeze_bought', 30, 'x')!.lines[1].ref).toBe('x');
  });
});

describe('quest earns', () => {
  it('normal: each completed quest pays tuning.points.quest with ref = id', () => {
    const r = day(MON, [qs(MON, ['a', 'b', 'c', 'e']), tap(MON, 'a'), tap(MON, 'b')]);
    expect(shape(r.ledger.lines)).toEqual([
      ['quest', P.quest, 'a'],
      ['quest', P.quest, 'b'],
    ]);
    expect(r.ledger.balance).toBe(2 * P.quest);
  });

  it('cap: a quest pays at most once a day; off-set and pre-set taps pay nothing', () => {
    const r = day(MON, [tap(MON, 'a'), qs(MON, ['a', 'b', 'c']), tap(MON, 'a'), tap(MON, 'a'), tap(MON, 'zzz')]);
    expect(shape(r.ledger.lines)).toEqual([['quest', P.quest, 'a']]);
  });

  it('no saved set: no quest lines at all', () => {
    expect(day(MON, [tap(MON, 'a')]).ledger.lines).toEqual([]);
  });

  it('protein completes hit_protein; a tap on hit_protein or log_workout pays nothing', () => {
    const r = day(MON, [qs(MON, ['hit_protein', 'log_workout', 'a']), tap(MON, 'hit_protein'), tap(MON, 'log_workout'), protein(MON), protein(MON)]);
    expect(shape(r.ledger.lines)).toEqual([['quest', P.quest, 'hit_protein']]);
  });

  it('midnight: taps at 23:59 and 00:00 local land on separate days and both pay', () => {
    const late = localDateKey(new Date(2026, 5, 1, 23, 59));
    const early = localDateKey(new Date(2026, 5, 2, 0, 0));
    expect([late, early]).toEqual([d(1), d(2)]);
    const r = run([qs(late, ['a', 'b', 'c', 'e']), tap(late, 'a'), qs(early, ['a', 'b', 'c', 'e']), tap(early, 'a')], late, early);
    expect(shape(r.days[0].lines)).toEqual([['quest', P.quest, 'a']]);
    expect(shape(r.days[1].lines)).toEqual([['quest', P.quest, 'a']]);
    expect(r.ledger.balance).toBe(2 * P.quest);
  });

  it('missed day: earlier points stay, the missed day adds nothing, the next day pays normally', () => {
    const r = run([...fullDay(d(1)), qs(d(2), ['a', 'b', 'c']), ...fullDay(d(3))], d(1), d(3));
    const dayPts = 3 * P.quest + P.allQuestsBonus;
    expect(r.days.map((x) => x.balance)).toEqual([dayPts, dayPts, 2 * dayPts]);
    expect(r.days[1].lines).toEqual([]);
  });
});

describe('all-quests bonus', () => {
  it('normal: completing the whole set pays one bonus line after the last quest line', () => {
    const r = day(MON, fullDay(MON));
    expect(shape(r.ledger.lines)).toEqual([
      ['quest', P.quest, 'a'],
      ['quest', P.quest, 'b'],
      ['quest', P.quest, 'c'],
      ['all_quests_bonus', P.allQuestsBonus, undefined],
    ]);
    expect(r.ledger.lines[3].ref).toBeUndefined();
  });

  it('partial set: no bonus', () => {
    const r = day(MON, [qs(MON, ['a', 'b', 'c', 'e']), tap(MON, 'a'), tap(MON, 'b'), tap(MON, 'c')]);
    expect(bySource(r.ledger.lines, 'all_quests_bonus')).toEqual([]);
  });

  it('cap: once a day even with repeated taps after completion', () => {
    const r = day(MON, [...fullDay(MON), tap(MON, 'a'), tap(MON, 'c')]);
    expect(bySource(r.ledger.lines, 'all_quests_bonus')).toHaveLength(1);
  });

  it('an empty saved set never pays a bonus', () => {
    expect(day(MON, [qs(MON, [])]).ledger.lines).toEqual([]);
  });

  it('midnight: finishing the set at 23:59 and the next set at 00:00 pays a bonus on each day', () => {
    const late = localDateKey(new Date(2026, 5, 1, 23, 59));
    const early = localDateKey(new Date(2026, 5, 2, 0, 0));
    const r = run([...fullDay(late), ...fullDay(early)], late, early);
    expect(r.days.map((x) => bySource(x.lines, 'all_quests_bonus').length)).toEqual([1, 1]);
  });

  it('missed day in between: no bonus that day, bonus on either side', () => {
    const r = run([...fullDay(d(1)), qs(d(2), ['a', 'b', 'c']), tap(d(2), 'a'), ...fullDay(d(3))], d(1), d(3));
    expect(r.days.map((x) => bySource(x.lines, 'all_quests_bonus').length)).toEqual([1, 0, 1]);
  });
});

describe('workout earn', () => {
  it('normal: a workout pays 30 and, as a separate line, the log_workout quest 10', () => {
    const r = day(MON, [qs(MON, ['log_workout', 'a', 'b', 'c']), wo(MON)]);
    expect(shape(r.ledger.lines)).toEqual([
      ['workout', P.workout, undefined],
      ['quest', P.quest, 'log_workout'],
    ]);
  });

  it('a workout on a rest day (no log_workout in the set) still pays the workout points', () => {
    const r = day(MON, [qs(MON, ['hit_protein', 'a', 'b']), wo(MON)]);
    expect(shape(r.ledger.lines)).toEqual([['workout', P.workout, undefined]]);
  });

  it('cap: two workouts on the same day pay once', () => {
    const r = day(MON, [qs(MON, ['log_workout', 'a', 'b']), wo(MON), wo(MON)]);
    expect(bySource(r.ledger.lines, 'workout')).toHaveLength(1);
    expect(bySource(r.ledger.lines, 'quest')).toHaveLength(1);
  });

  it('a workout before the set is saved pays 30 at once and the quest when the set lands', () => {
    const r = day(MON, [wo(MON), qs(MON, ['log_workout', 'a', 'b'])]);
    expect(shape(r.ledger.lines)).toEqual([
      ['workout', P.workout, undefined],
      ['quest', P.quest, 'log_workout'],
    ]);
  });

  it('midnight: workouts at 23:59 and 00:00 local both pay; same day pays once', () => {
    const late = localDateKey(new Date(2026, 5, 1, 23, 59));
    const early = localDateKey(new Date(2026, 5, 2, 0, 0));
    const sameDay = localDateKey(new Date(2026, 5, 2, 0, 30));
    const r = run([wo(late), wo(early), wo(sameDay)], late, early);
    expect(r.days.map((x) => bySource(x.lines, 'workout').length)).toEqual([1, 1]);
    expect(r.ledger.balance).toBe(2 * P.workout);
  });

  it('missed day: a workout on a missed day still pays (points land on missed days)', () => {
    const r = run([...fullDay(d(1)), qs(d(2), ['log_workout', 'a', 'b', 'c']), wo(d(2)), ...fullDay(d(3))], d(1), d(3));
    expect(r.days[1].streak).toBe(0);
    expect(shape(r.days[1].lines)).toEqual([
      ['workout', P.workout, undefined],
      ['quest', P.quest, 'log_workout'],
    ]);
  });
});

describe('PR earns', () => {
  const base: ExerciseBests = { bench: 70, squat: 90, dead: 110, row: 50 };

  it('normal: a PR pays tuning.points.pr with ref = exercise; baseline exercises do not', () => {
    const r = day(MON, [wo(MON, [set('bench', 65, 5), set('ohp', 40, 5)])], { bests: base });
    expect(shape(bySource(r.ledger.lines, 'pr'))).toEqual([['pr', P.pr, 'bench']]);
    expect(r.bests.bench).toBeCloseTo(65 * (1 + 5 / 30));
    expect(r.bests.ohp).toBeCloseTo(40 * (1 + 5 / 30));
  });

  it('cap: at most prAwardsPerDay awards per day across sessions; bests still update', () => {
    const r = day(
      MON,
      [
        wo(MON, [set('bench', 80, 5), set('squat', 100, 5)]),
        wo(MON, [set('dead', 130, 5), set('row', 70, 5), set('bench', 90, 5)]),
      ],
      { bests: base },
    );
    expect(TUNING.prAwardsPerDay).toBe(3);
    expect(shape(bySource(r.ledger.lines, 'pr'))).toEqual([
      ['pr', P.pr, 'bench'],
      ['pr', P.pr, 'squat'],
      ['pr', P.pr, 'dead'],
    ]);
    expect(r.missionFacts.prCount).toBe(5);
    expect(r.bests.row).toBeCloseTo(70 * (1 + 5 / 30));
    expect(r.bests.bench).toBeCloseTo(90 * (1 + 5 / 30));
  });

  it('cap of 0 pays no PRs', () => {
    const r = day(MON, [wo(MON, [set('bench', 80, 5)])], { bests: base, tuning: { ...TUNING, prAwardsPerDay: 0 } });
    expect(bySource(r.ledger.lines, 'pr')).toEqual([]);
  });

  it('midnight: the cap resets at local midnight', () => {
    const late = localDateKey(new Date(2026, 5, 1, 23, 59));
    const early = localDateKey(new Date(2026, 5, 2, 0, 0));
    const r = run(
      [
        wo(late, [set('a', 10, 5), set('b', 10, 5), set('c', 10, 5), set('e', 10, 5)]),
        wo(late, [set('a', 11, 5), set('b', 11, 5), set('c', 11, 5), set('e', 11, 5)]),
        wo(early, [set('a', 12, 5), set('b', 12, 5), set('c', 12, 5), set('e', 12, 5)]),
      ],
      late,
      early,
    );
    expect(r.days.map((x) => bySource(x.lines, 'pr').length)).toEqual([3, 3]);
  });

  it('missed day: a PR on a missed day still pays', () => {
    const r = run([wo(d(1), [set('a', 10, 5)]), wo(d(2), [set('a', 20, 5)]), ...fullDay(d(3))], d(1), d(3));
    expect(r.days[1].streak).toBe(0);
    expect(shape(bySource(r.days[1].lines, 'pr'))).toEqual([['pr', P.pr, 'a']]);
  });
});

describe('side mission', () => {
  it('normal: pays once, on the day the target is reached, ref = mission id', () => {
    const m = mission(d(1), 'log_3_workouts');
    const r = run([m, wo(d(1)), wo(d(3)), wo(d(5)), wo(d(6))], d(1), d(7));
    const lines = r.ledger.lines.filter((l) => l.source === 'side_mission');
    expect(lines).toEqual([{ date: d(5), source: 'side_mission', points: P.sideMission, ref: 'log_3_workouts' }]);
  });

  it('cap: once per week even when progress keeps going past the target', () => {
    const r = run([mission(d(1), 'pr_anything'), wo(d(1), [set('a', 10, 5)]), wo(d(2), [set('a', 20, 5)]), wo(d(3), [set('a', 30, 5)])], d(1), d(4));
    expect(bySource(r.ledger.lines, 'side_mission')).toHaveLength(1);
    expect(bySource(r.ledger.lines, 'side_mission')[0].date).toBe(d(2));
  });

  it('a new week is a new mission: pays again the next week', () => {
    const r = run(
      [mission(d(1), 'log_3_workouts'), wo(d(1)), wo(d(2)), wo(d(3)), mission(d(8), 'log_3_workouts'), wo(d(8)), wo(d(9)), wo(d(10))],
      d(1),
      d(10),
    );
    expect(bySource(r.ledger.lines, 'side_mission').map((l) => l.date)).toEqual([d(3), d(10)]);
  });

  it('midnight: Sunday 23:59 and Monday 00:00 are different weeks (no carry-over)', () => {
    const sun = localDateKey(new Date(2026, 5, 7, 23, 59));
    const monNext = localDateKey(new Date(2026, 5, 8, 0, 0));
    expect(weekStartOf(sun)).toBe(d(1));
    expect(weekStartOf(monNext)).toBe(d(8));
    const r = run([mission(d(1), 'log_3_workouts'), wo(d(5)), wo(d(6)), wo(sun), mission(d(8), 'log_3_workouts'), wo(monNext)], d(5), monNext);
    expect(bySource(r.ledger.lines, 'side_mission').map((l) => l.date)).toEqual([sun]);
  });

  it('missed days count toward the mission too (workout on a missed day)', () => {
    const r = run([mission(d(1), 'log_3_workouts'), wo(d(1)), wo(d(2)), wo(d(3)), ...fullDay(d(4))], d(1), d(4));
    expect(r.days[2].streak).toBe(0);
    expect(bySource(r.days[2].lines, 'side_mission')).toHaveLength(1);
  });

  it('pays once when several events on the completion day each satisfy it', () => {
    // pr_anything (target 1): three workouts on d(2), each a PR over the bests so far, and three
    // workouts for a workout_days target-1 mission. Every event after the first also meets target.
    const prDay = day(d(2), [wo(d(2), [set('a', 20, 5)]), wo(d(2), [set('a', 30, 5)]), wo(d(2), [set('a', 40, 5)])], {
      bests: { a: 10 },
      mission: { assigned: mission(d(1), 'pr_anything'), earlierDays: [] },
    });
    expect(bySource(prDay.ledger.lines, 'pr')).toHaveLength(3);
    expect(bySource(prDay.ledger.lines, 'side_mission')).toEqual([
      { date: d(2), source: 'side_mission', points: P.sideMission, ref: 'pr_anything' },
    ]);
    const woDay = day(d(2), [wo(d(2)), protein(d(2)), wo(d(2)), wo(d(2))], {
      mission: { assigned: mission(d(1), 'one_workout'), earlierDays: [] },
      tuning: { ...TUNING, sideMissions: [{ id: 'one_workout', kind: 'workout_days', target: 1 }] },
    });
    expect(bySource(woDay.ledger.lines, 'side_mission')).toHaveLength(1);
  });

  it('a mission context from another week is ignored', () => {
    const r = day(d(8), [wo(d(8))], {
      mission: { assigned: mission(d(1), 'pr_anything'), earlierDays: [] },
      tuning: { ...TUNING, sideMissions: [{ id: 'pr_anything', kind: 'workout_days', target: 1 }] },
    });
    expect(bySource(r.ledger.lines, 'side_mission')).toEqual([]);
  });
});

describe('streak milestones', () => {
  it('normal: the 7th counted day pays tuning points, ref = days', () => {
    const events = [1, 2, 3, 4, 5, 6, 7].flatMap((n) => fullDay(d(n)));
    const r = run(events, d(1), d(7));
    expect(r.days[6].streak).toBe(7);
    expect(bySource(r.days[6].lines, 'streak_milestone')).toEqual([
      { date: d(7), source: 'streak_milestone', points: 50, ref: '7' },
    ]);
    expect(r.ledger.lines.filter((l) => l.source === 'streak_milestone')).toHaveLength(1);
  });

  it('milestoneLine: nothing when the step reached no milestone', () => {
    expect(milestoneLine(MON, { milestonePoints: 0 })).toBeUndefined();
    expect(milestoneLine(MON, { milestonePoints: 150, milestoneDays: 30 })).toEqual({
      date: MON,
      source: 'streak_milestone',
      points: 150,
      ref: '30',
    });
  });

  it('missed day resets; reaching 7 again pays again', () => {
    const run1 = [1, 2, 3, 4, 5, 6, 7].flatMap((n) => fullDay(d(n)));
    const run2 = [9, 10, 11, 12, 13, 14, 15].flatMap((n) => fullDay(d(n)));
    const r = run([...run1, qs(d(8), ['a', 'b', 'c']), ...run2], d(1), d(15));
    expect(r.days[7].streak).toBe(0);
    expect(bySource(r.ledger.lines, 'streak_milestone').map((l) => l.date)).toEqual([d(7), d(15)]);
  });

  it('cap: a streak held at 7 through a freeze-covered day does not pay again', () => {
    const events = [
      ...[1, 2, 3, 4, 5, 6].flatMap((n) => fullDay(d(n))),
      // buy a freeze on day 6 (balance 6 * 55 = 330 >= price)
      buy(d(6)),
      ...fullDay(d(7)),
      qs(d(8), ['a', 'b', 'c']),
      ...fullDay(d(9)),
    ];
    const r = run(events, d(1), d(9));
    expect(r.days[7].streak).toBe(7);
    expect(r.days[7].freezes).toBe(0);
    expect(bySource(r.ledger.lines, 'streak_milestone').map((l) => l.date)).toEqual([d(7)]);
  });

  it('midnight: day 7 completed at 23:59 pays on day 7; 00:00 work belongs to day 8', () => {
    const late = localDateKey(new Date(2026, 5, 7, 23, 59));
    const early = localDateKey(new Date(2026, 5, 8, 0, 0));
    const events = [1, 2, 3, 4, 5, 6].flatMap((n) => fullDay(d(n)));
    const r = run([...events, ...fullDay(late), ...fullDay(early)], d(1), early);
    expect(bySource(r.ledger.lines, 'streak_milestone').map((l) => l.date)).toEqual([d(7)]);
  });
});

describe('freeze_bought (spend)', () => {
  const rich = { balance: 1000 };

  it('normal: spends the tuning price and adds one held freeze', () => {
    const r = day(MON, [buy(MON)], rich);
    expect(r.ledger.lines).toEqual([{ date: MON, source: 'freeze_bought', points: -PRICE }]);
    expect(r.ledger.balance).toBe(1000 - PRICE);
    expect(r.streak.freezes).toBe(1);
  });

  it('spend failure: insufficient balance changes nothing (no line, no freeze)', () => {
    const r = day(MON, [buy(MON)], { balance: PRICE - 1 });
    expect(r.ledger.lines).toEqual([]);
    expect(r.ledger.balance).toBe(PRICE - 1);
    expect(r.streak.freezes).toBe(0);
  });

  it('exact balance succeeds and leaves 0; a second buy then fails', () => {
    const r = day(MON, [buy(MON), buy(MON)], { balance: PRICE });
    expect(r.ledger.balance).toBe(0);
    expect(r.streak.freezes).toBe(1);
    expect(bySource(r.ledger.lines, 'freeze_bought')).toHaveLength(1);
  });

  it('cap: at max held the buy fails and changes nothing, even with the points', () => {
    const r = day(MON, [buy(MON), buy(MON), buy(MON)], rich);
    expect(r.streak.freezes).toBe(MAX);
    expect(bySource(r.ledger.lines, 'freeze_bought')).toHaveLength(MAX);
    expect(r.ledger.balance).toBe(1000 - MAX * PRICE);

    const atMax = day(MON, [buy(MON)], { balance: 1000, streak: { streak: 3, freezes: MAX } });
    expect(atMax.ledger.lines).toEqual([]);
    expect(atMax.ledger.balance).toBe(1000);
    expect(atMax.streak).toEqual({ streak: 3, freezes: MAX });
  });

  it('points earned earlier the same day can pay; points earned later cannot', () => {
    const before = day(MON, [...fullDay(MON), buy(MON)], { balance: PRICE - 10 });
    expect(before.streak.freezes).toBe(1);
    expect(before.ledger.balance).toBe(PRICE - 10 + 3 * P.quest + P.allQuestsBonus - PRICE);

    const after = day(MON, [buy(MON), ...fullDay(MON)], { balance: PRICE - 10 });
    expect(after.streak.freezes).toBe(0);
    expect(bySource(after.ledger.lines, 'freeze_bought')).toEqual([]);
  });

  it('midnight: balance earned at 23:59 pays for a freeze bought at 00:00', () => {
    const late = localDateKey(new Date(2026, 5, 1, 23, 59));
    const early = localDateKey(new Date(2026, 5, 2, 0, 0));
    const tuning: Tuning = { ...TUNING, freezes: { ...TUNING.freezes, price: 30 } };
    const r = run([wo(late), buy(early)], late, early, tuning);
    expect(r.days[1].lines).toEqual([{ date: early, source: 'freeze_bought', points: -30 }]);
    expect(r.days[1].balance).toBe(0);
    expect(r.days[1].freezes).toBe(1);
  });

  it('missed day: a freeze bought on the missed day itself covers it', () => {
    const r = run([...fullDay(d(1)), ...fullDay(d(2)), buy(d(3)), qs(d(3), ['a', 'b', 'c']), ...fullDay(d(4))], d(1), d(4), {
      ...TUNING,
      freezes: { ...TUNING.freezes, price: 50 },
    });
    expect(r.days[2].streak).toBe(2);
    expect(r.days[2].freezes).toBe(0);
    expect(bySource(r.days[2].lines, 'freeze_bought')).toHaveLength(1);
  });
});

describe('balance never negative', () => {
  it('a long run of failed buys from zero keeps balance at 0 with no lines', () => {
    const r = day(MON, [buy(MON), buy(MON), buy(MON)]);
    expect(r.ledger.balance).toBe(0);
    expect(r.ledger.lines).toEqual([]);
  });

  it('running balance stays >= 0 after every line, and equals the line sum, over mixed days', () => {
    const tuning: Tuning = { ...TUNING, freezes: { ...TUNING.freezes, price: 40, maxHeld: 5 } };
    const events: DomainEvent[] = [];
    for (let n = 1; n <= 14; n++) {
      events.push(buy(d(n)), buy(d(n)));
      if (n % 3 !== 0) events.push(...fullDay(d(n)));
      events.push(buy(d(n)));
    }
    const r = run(events, d(1), d(14), tuning);
    let running = 0;
    for (const l of r.ledger.lines) {
      running += l.points;
      expect(running).toBeGreaterThanOrEqual(0);
    }
    expect(running).toBe(r.ledger.balance);
    expect(balanceOf(r.ledger.lines)).toBe(r.ledger.balance);
    for (const x of r.days) expect(x.balance).toBeGreaterThanOrEqual(0);
  });

  it('opening ledger balance must be consistent: a negative opening balance is rejected', () => {
    expect(() => day(MON, [], { balance: -1 })).toThrow();
  });
});

describe('scenario line shapes (days 1 and 7 of the frozen scenario)', () => {
  it('day 1: workout 30, 4 quests, bonus; balance 95', () => {
    const r = day(MON, [
      qs(MON, ['downloaded_app', 'log_workout', 'water_2l', 'gym_meme']),
      { type: 'quest_completed', date: MON, questId: 'downloaded_app', via: 'auto' },
      wo(MON, [set('bench', 60, 5), set('squat', 80, 5)]),
      tap(MON, 'water_2l'),
      tap(MON, 'gym_meme'),
    ]);
    expect(shape(r.ledger.lines)).toEqual([
      ['quest', 10, 'downloaded_app'],
      ['workout', 30, undefined],
      ['quest', 10, 'log_workout'],
      ['quest', 10, 'water_2l'],
      ['quest', 10, 'gym_meme'],
      ['all_quests_bonus', 25, undefined],
    ]);
    expect(r.ledger.balance).toBe(95);
    expect(r.ledger.lines.every((l) => l.date === MON)).toBe(true);
  });
});
