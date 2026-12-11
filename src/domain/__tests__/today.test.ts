import { TUNING } from '../../config/tuning';
import { QUEST_DOWNLOADED_APP, QUEST_HIT_PROTEIN, QUEST_LOG_WORKOUT } from '../../data/quests';
import { localDateKey } from '../dates';
import { addDays } from '../days';
import { replay } from '../replay';
import { stepSwoleXp, swoleLevel } from '../swole';
import { dayOutcomes, isTappableQuest, questTapEvents, todayState } from '../today';
import type { DomainEvent, InitialState, LocalDate } from '../types';
import { pointsHistory } from '../workoutHistory';

const P = TUNING.points;

// 2026-06-01 is a Monday.
const MON = '2026-06-01';
const d = (n: number): LocalDate => addDays(MON, n - 1);
const init: InitialState = { trainingDays: [1, 3, 5], startDate: MON };

const qs = (date: LocalDate, questIds: string[]): DomainEvent => ({ type: 'quest_set_saved', date, questIds });
const tap = (date: LocalDate, questId: string): DomainEvent => ({ type: 'quest_completed', date, questId, via: 'tap' });
const buy = (date: LocalDate): DomainEvent => ({ type: 'freeze_bought', date });
const wo = (date: LocalDate, weightKg = 60, reps = 5): DomainEvent => ({
  type: 'workout_finished',
  date,
  sets: [{ exerciseId: 'bench_press', weightKg, reps }],
});
const mission = (date: LocalDate, missionId: string): DomainEvent => ({
  type: 'side_mission_assigned',
  weekStart: date,
  missionId,
});

const HONOR = ['water_2l', 'make_bed', 'gym_meme'];
/** Three honor quests, all tapped: 3 * quest + bonus, counts for the streak. */
const fullDay = (date: LocalDate): DomainEvent[] => [qs(date, HONOR), ...HONOR.map((id) => tap(date, id))];
const FULL = 3 * P.quest + P.allQuestsBonus;
const fullDays = (from: number, to: number): DomainEvent[] => {
  const out: DomainEvent[] = [];
  for (let n = from; n <= to; n++) out.push(...fullDay(d(n)));
  return out;
};

const historySum = (events: readonly DomainEvent[], through?: LocalDate): number =>
  pointsHistory(replay(events, init, TUNING, through)).reduce((acc, l) => acc + l.points, 0);

describe('isTappableQuest', () => {
  it('honor-system quests are tappable; log_workout, hit_protein and downloaded_app are not', () => {
    expect(isTappableQuest('water_2l')).toBe(true);
    expect(isTappableQuest('steps_8k')).toBe(true);
    expect(isTappableQuest(QUEST_LOG_WORKOUT)).toBe(false);
    expect(isTappableQuest(QUEST_HIT_PROTEIN)).toBe(false);
    expect(isTappableQuest(QUEST_DOWNLOADED_APP)).toBe(false);
  });
});

describe('questTapEvents', () => {
  const at = (n: number, h = 12): Date => new Date(2026, 5, n, h, 0, 0);

  it('a tappable quest in the saved set: one quest_completed, via tap, dated the local day', () => {
    expect(questTapEvents([qs(d(1), HONOR)], 'make_bed', at(1))).toEqual([
      { type: 'quest_completed', date: d(1), questId: 'make_bed', via: 'tap' },
    ]);
  });

  it('nothing for an auto quest, a quest not in the set, an already-done quest, or no saved set', () => {
    const set = qs(d(1), [QUEST_LOG_WORKOUT, QUEST_DOWNLOADED_APP, 'water_2l']);
    expect(questTapEvents([set], QUEST_LOG_WORKOUT, at(1))).toEqual([]);
    expect(questTapEvents([set], QUEST_DOWNLOADED_APP, at(1))).toEqual([]);
    expect(questTapEvents([set], 'make_bed', at(1))).toEqual([]);
    expect(questTapEvents([set, tap(d(1), 'water_2l')], 'water_2l', at(1))).toEqual([]);
    expect(questTapEvents([], 'water_2l', at(1))).toEqual([]);
  });

  it("another day's set does not count", () => {
    expect(questTapEvents([qs(d(1), HONOR)], 'make_bed', at(2))).toEqual([]);
  });

  it('local midnight: 23:59:59.999 taps into that day; 00:00 into the next day only if its set has the quest', () => {
    const events = [qs(d(1), HONOR), qs(d(2), ['rest_walk', 'make_bed', 'sleep_7h'])];
    expect(questTapEvents(events, 'water_2l', new Date(2026, 5, 1, 23, 59, 59, 999))).toEqual([
      { type: 'quest_completed', date: d(1), questId: 'water_2l', via: 'tap' },
    ]);
    expect(questTapEvents(events, 'water_2l', new Date(2026, 5, 2, 0, 0, 0, 0))).toEqual([]);
    expect(questTapEvents(events, 'make_bed', new Date(2026, 5, 2, 0, 0, 0, 0))).toEqual([
      { type: 'quest_completed', date: d(2), questId: 'make_bed', via: 'tap' },
    ]);
  });
});

describe('todayState: before anything is known', () => {
  it('no initial state: zero balance and streak, starting freezes, no quests, first milestone next', () => {
    const s = todayState([], null, d(1), TUNING);
    expect(s.date).toBe(d(1));
    expect(s.balance).toBe(0);
    expect(s.streak).toBe(0);
    expect(s.freezes).toBe(TUNING.freezes.starting);
    expect(s.maxFreezes).toBe(TUNING.freezes.maxHeld);
    expect(s.quests).toEqual([]);
    expect(s.allDone).toBe(false);
    expect(s.nextMilestone).toEqual({ days: 7, points: 50, daysLeft: 7 });
    expect(s.sideMission).toBeNull();
    expect(s.companion).toEqual({ level: 0, maxLevel: 4, decay: 'none', missedInRow: 0 });
  });
});

describe("todayState: today's quests", () => {
  it('the saved set in order, with done and auto flags', () => {
    const events = [qs(d(1), [QUEST_LOG_WORKOUT, 'water_2l', 'make_bed', 'gym_meme']), tap(d(1), 'make_bed')];
    const s = todayState(events, init, d(1), TUNING);
    expect(s.quests).toEqual([
      { id: QUEST_LOG_WORKOUT, title: 'Log a workout', done: false, auto: true },
      { id: 'water_2l', title: 'Drink 2L water', done: false, auto: false },
      { id: 'make_bed', title: 'Make your bed', done: true, auto: false },
      { id: 'gym_meme', title: 'Send a friend a gym meme', done: false, auto: false },
    ]);
    expect(s.questsDone).toBe(1);
    expect(s.allDone).toBe(false);
    expect(s.allDoneBonus).toEqual({ points: P.allQuestsBonus, paid: false });
    expect(s.balance).toBe(P.quest);
  });

  it('log_workout completes from the workout; all done pays the +25 bonus once, as a ledger line', () => {
    const events = [qs(d(1), [QUEST_LOG_WORKOUT, 'water_2l', 'make_bed']), tap(d(1), 'water_2l'), tap(d(1), 'make_bed'), wo(d(1))];
    const s = todayState(events, init, d(1), TUNING);
    expect(s.quests.map((q) => q.done)).toEqual([true, true, true]);
    expect(s.allDone).toBe(true);
    expect(s.allDoneBonus).toEqual({ points: P.allQuestsBonus, paid: true });
    const lines = replay(events, init, TUNING).days[0].ledger;
    expect(lines.filter((l) => l.source === 'all_quests_bonus')).toEqual([{ date: d(1), source: 'all_quests_bonus', points: 25 }]);
    expect(s.balance).toBe(P.workout + 3 * P.quest + P.allQuestsBonus);
  });

  it('a quest id missing from the catalog still shows (title = id)', () => {
    const s = todayState([qs(d(1), ['retired_quest'])], init, d(1), TUNING);
    expect(s.quests).toEqual([{ id: 'retired_quest', title: 'retired_quest', done: false, auto: false }]);
  });

  it('no set saved for today yet (day open not run): no quests, yesterday is still judged', () => {
    const s = todayState(fullDays(1, 1), init, d(3), TUNING);
    expect(s.quests).toEqual([]);
    expect(s.allDone).toBe(false);
    expect(s.streak).toBe(0); // d(2) missed
  });
});

describe('todayState: balance equals the Points history sum', () => {
  it('with earns, a freeze buy, a PR, a side mission and a milestone', () => {
    const events = [
      mission(d(1), 'log_3_workouts'),
      ...fullDays(1, 7),
      wo(d(1), 60),
      wo(d(3), 70),
      wo(d(5), 80),
      buy(d(6)),
      qs(d(8), HONOR),
      tap(d(8), 'water_2l'),
    ];
    for (const today of [d(8), d(9), d(12)]) {
      const s = todayState(events, init, today, TUNING);
      expect(s.balance).toBe(historySum(events));
      expect(s.balance).toBe(historySum(events, today));
    }
    expect(todayState(events, init, d(8), TUNING).balance).toBeGreaterThan(7 * FULL);
  });

  it('events dated after today (clock moved back) still count: balance = every shown line', () => {
    const events = fullDays(1, 3);
    expect(todayState(events, init, d(2), TUNING).balance).toBe(historySum(events));
  });
});

describe('todayState: streak, milestones, freezes', () => {
  it('5 counted days, today open: streak 5, "2 days to the 7-day bonus"', () => {
    const events = [...fullDays(1, 5), qs(d(6), HONOR)];
    const s = todayState(events, init, d(6), TUNING);
    expect(s.streak).toBe(5);
    expect(s.nextMilestone).toEqual({ days: 7, points: 50, daysLeft: 2 });
  });

  it('today counted reaching 7: the milestone is paid, the next one is 30', () => {
    const s = todayState(fullDays(1, 7), init, d(7), TUNING);
    expect(s.streak).toBe(7);
    expect(s.nextMilestone).toEqual({ days: 30, points: 150, daysLeft: 23 });
    expect(s.balance).toBe(7 * FULL + 50);
  });

  it('past the last milestone: no next milestone', () => {
    const s = todayState(fullDays(1, 101), init, d(101), TUNING);
    expect(s.streak).toBe(101);
    expect(s.nextMilestone).toBeNull();
  });

  it('3 missed days with no freeze: streak 0, companion shrinking for 3 days in a row', () => {
    const s = todayState(fullDays(1, 4), init, d(8), TUNING);
    expect(s.streak).toBe(0);
    expect(s.freezes).toBe(0);
    expect(s.companion.decay).toBe('shrinking');
    expect(s.companion.missedInRow).toBe(3);
  });

  it('one freeze held: it covers the first missed day, the streak holds, the companion is frozen', () => {
    // 4 full days = 220 points; a freeze costs 100.
    const events = [...fullDays(1, 4), buy(d(4))];
    const s = todayState(events, init, d(6), TUNING);
    expect(s.streak).toBe(4);
    expect(s.freezes).toBe(0);
    expect(s.companion.decay).toBe('frozen');
    expect(s.companion.missedInRow).toBe(0);
    expect(todayState(events, init, d(5), TUNING).freezes).toBe(1);
  });

  it('local midnight: 23:59:59.999 the half-done day is open; 00:00 it is missed', () => {
    const events = [...fullDays(1, 1), qs(d(2), HONOR), tap(d(2), 'water_2l')];
    const late = todayState(events, init, localDateKey(new Date(2026, 5, 2, 23, 59, 59, 999)), TUNING);
    expect(late.streak).toBe(1);
    expect(late.quests.map((q) => q.id)).toEqual(HONOR);
    expect(late.companion.decay).toBe('none');
    const next = todayState(events, init, localDateKey(new Date(2026, 5, 3, 0, 0, 0, 0)), TUNING);
    expect(next.date).toBe(d(3));
    expect(next.streak).toBe(0);
    expect(next.quests).toEqual([]);
    expect(next.companion.decay).toBe('shrinking');
  });
});

describe('todayState: companion', () => {
  it("level is the replay's swole level for today", () => {
    const events = fullDays(1, 8);
    const s = todayState(events, init, d(8), TUNING);
    const r = replay(events, init, TUNING);
    expect(s.companion.level).toBe(r.days[r.days.length - 1].swoleLevel);
    expect(s.companion.level).toBe(2); // 8 xp: thresholds 3 and 7
  });
});

describe('dayOutcomes', () => {
  it('matches the outcomes replay used: folding stepSwoleXp over them gives every day its swole level', () => {
    const events = [
      ...fullDays(1, 6),
      buy(d(6)), // 330 -> 230, one freeze
      // d(7) covered, d(8) missed
      ...fullDays(9, 12),
      buy(d(12)),
      buy(d(12)), // second freeze (max 2)
      buy(d(12)), // over max: no line
      // d(13), d(14) covered, d(15) missed, d(16) missed
      qs(d(17), HONOR),
      tap(d(17), 'water_2l'),
    ];
    const r = replay(events, init, TUNING, d(18));
    const outcomes = dayOutcomes(r, events, init, TUNING);
    expect(outcomes.slice(6, 8)).toEqual(['covered', 'missed']);
    expect(outcomes.slice(12, 18)).toEqual(['covered', 'covered', 'missed', 'missed', 'missed', 'open']);
    let xp = 0;
    outcomes.forEach((o, i) => {
      xp = stepSwoleXp(xp, o, TUNING);
      expect(swoleLevel(xp, TUNING)).toBe(r.days[i].swoleLevel);
    });
  });
});

describe('todayState: weekly side mission', () => {
  it('log_3_workouts: progress counts workout days this week; done pays 150', () => {
    const base = [mission(d(1), 'log_3_workouts'), wo(d(1)), wo(d(3))];
    const s = todayState(base, init, d(4), TUNING);
    expect(s.sideMission).toEqual({
      id: 'log_3_workouts',
      kind: 'workout_days',
      weekStart: d(1),
      target: 3,
      progress: 2,
      done: false,
      points: P.sideMission,
    });
    const done = todayState([...base, wo(d(5)), wo(d(6))], init, d(6), TUNING);
    expect(done.sideMission?.progress).toBe(3);
    expect(done.sideMission?.done).toBe(true);
    expect(done.balance).toBe(4 * P.workout + P.sideMission);
  });

  it('pr_anything: the first session is a baseline, a heavier one is the PR', () => {
    const base = [mission(d(1), 'pr_anything'), wo(d(1), 60)];
    expect(todayState(base, init, d(2), TUNING).sideMission?.progress).toBe(0);
    const s = todayState([...base, wo(d(2), 70)], init, d(2), TUNING);
    expect(s.sideMission?.progress).toBe(1);
    expect(s.sideMission?.done).toBe(true);
  });

  it('protein_days counts days with the target reached', () => {
    const events: DomainEvent[] = [
      mission(d(1), 'protein_5_days'),
      { type: 'protein_target_reached', date: d(1) },
      { type: 'protein_target_reached', date: d(2) },
    ];
    expect(todayState(events, init, d(3), TUNING).sideMission?.progress).toBe(2);
  });

  it('local midnight Sunday -> Monday: the new week starts at 0, and has no mission until one is saved', () => {
    const events = [mission(d(1), 'log_3_workouts'), wo(d(1)), wo(d(7))];
    const sun = todayState(events, init, localDateKey(new Date(2026, 5, 7, 23, 59, 59, 999)), TUNING);
    expect(sun.sideMission?.progress).toBe(2);
    const monAt = localDateKey(new Date(2026, 5, 8, 0, 0, 0, 0));
    expect(todayState(events, init, monAt, TUNING).sideMission).toBeNull();
    const mon = todayState([...events, mission(d(8), 'log_3_workouts')], init, monAt, TUNING);
    expect(mon.sideMission?.weekStart).toBe(d(8));
    expect(mon.sideMission?.progress).toBe(0);
  });

  it('a saved mission id no longer in tuning: no side mission shown', () => {
    expect(todayState([mission(d(1), 'retired')], init, d(1), TUNING).sideMission).toBeNull();
  });
});
