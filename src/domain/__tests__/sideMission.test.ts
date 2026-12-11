import { TUNING, type SideMissionDef, type Tuning } from '../../config/tuning';
import { localDateKey } from '../dates';
import { addDays, dateRange, weekStartOf } from '../days';
import {
  assignedMission,
  drawSideMission,
  findSideMission,
  missionCompletedOn,
  missionDayFacts,
  missionProgress,
  sideMissionLine,
  type MissionDayFacts,
} from '../sideMission';
import type { DomainEvent } from '../types';

const WEEK = '2026-06-01'; // Monday
const SUNDAY = '2026-06-07';
const NEXT_MONDAY = '2026-06-08';

const workouts3: SideMissionDef = { id: 'log_3_workouts', kind: 'workout_days', target: 3 };
const protein5: SideMissionDef = { id: 'protein_5_days', kind: 'protein_days', target: 5 };
const prAny: SideMissionDef = { id: 'pr_anything', kind: 'prs', target: 1 };
const prs3: SideMissionDef = { id: 'pr_3', kind: 'prs', target: 3 };

const fact = (date: string, f: Partial<Omit<MissionDayFacts, 'date'>> = {}): MissionDayFacts => ({
  date,
  workedOut: false,
  proteinReached: false,
  prCount: 0,
  ...f,
});
const worked = (date: string): MissionDayFacts => fact(date, { workedOut: true });
const protein = (date: string): MissionDayFacts => fact(date, { proteinReached: true });

describe('drawSideMission', () => {
  const seeds = Array.from({ length: 300 }, (_, i) => `install-${i}`);
  const ids = TUNING.sideMissions.map((m) => m.id);

  it('is stable for a seed: same install id + week -> same mission, any day of that week', () => {
    for (const seed of seeds.slice(0, 50)) {
      const monday = drawSideMission(seed, WEEK, TUNING);
      for (const d of dateRange(WEEK, SUNDAY)) expect(drawSideMission(seed, d, TUNING)).toEqual(monday);
    }
  });

  it('returns the event to save: weekStart = the Monday on or before the date', () => {
    expect(drawSideMission('x', '2026-06-04', TUNING)).toEqual({
      type: 'side_mission_assigned',
      weekStart: WEEK,
      missionId: expect.any(String),
    });
  });

  it('draws only from tuning.sideMissions and reaches every mission across seeds', () => {
    const drawn = new Set(seeds.map((s) => drawSideMission(s, WEEK, TUNING).missionId));
    for (const id of drawn) expect(ids).toContain(id);
    expect(drawn.size).toBe(ids.length);
  });

  it('varies with the week for one install id', () => {
    const weeks = Array.from({ length: 30 }, (_, i) => addDays(WEEK, 7 * i));
    const drawn = new Set(weeks.map((w) => drawSideMission('one', w, TUNING).missionId));
    expect(drawn.size).toBeGreaterThan(1);
  });

  it('local-midnight boundary: Sunday 23:59 draws for the old week, Monday 00:00 for the new', () => {
    const sun = localDateKey(new Date(2026, 5, 7, 23, 59, 59));
    const mon = localDateKey(new Date(2026, 5, 8, 0, 0, 0));
    expect(drawSideMission('x', sun, TUNING).weekStart).toBe(WEEK);
    expect(drawSideMission('x', mon, TUNING).weekStart).toBe(NEXT_MONDAY);
    expect(drawSideMission('x', sun, TUNING)).toEqual(drawSideMission('x', WEEK, TUNING));
    expect(drawSideMission('x', mon, TUNING)).toEqual(drawSideMission('x', NEXT_MONDAY, TUNING));
  });

  it('a one-mission list always draws it; an empty list throws', () => {
    const one: Tuning = { ...TUNING, sideMissions: [prAny] };
    for (const s of seeds.slice(0, 20)) expect(drawSideMission(s, WEEK, one).missionId).toBe('pr_anything');
    expect(() => drawSideMission('x', WEEK, { ...TUNING, sideMissions: [] })).toThrow();
  });
});

describe('findSideMission / assignedMission', () => {
  it('finds a mission by id in tuning; unknown id -> undefined', () => {
    expect(findSideMission('log_3_workouts', TUNING)).toEqual(workouts3);
    expect(findSideMission('nope', TUNING)).toBeUndefined();
  });

  it('the first side_mission_assigned for that week wins (saved like quest sets)', () => {
    const events: DomainEvent[] = [
      { type: 'side_mission_assigned', weekStart: NEXT_MONDAY, missionId: 'pr_anything' },
      { type: 'side_mission_assigned', weekStart: WEEK, missionId: 'log_3_workouts' },
      { type: 'side_mission_assigned', weekStart: WEEK, missionId: 'protein_5_days' },
    ];
    expect(assignedMission(events, WEEK)?.missionId).toBe('log_3_workouts');
    expect(assignedMission(events, NEXT_MONDAY)?.missionId).toBe('pr_anything');
    expect(assignedMission(events, addDays(WEEK, 14))).toBeUndefined();
  });

  it('no assignment that week -> undefined (no mission, nothing pays)', () => {
    expect(assignedMission([], WEEK)).toBeUndefined();
  });
});

describe('missionDayFacts', () => {
  it('derives the day facts from that day\'s events', () => {
    const events: DomainEvent[] = [
      { type: 'workout_finished', date: WEEK, sets: [] },
      { type: 'workout_finished', date: WEEK, sets: [] },
      { type: 'protein_target_reached', date: WEEK },
      { type: 'protein_target_reached', date: WEEK },
    ];
    expect(missionDayFacts(WEEK, events, 4)).toEqual({
      date: WEEK,
      workedOut: true,
      proteinReached: true,
      prCount: 4,
    });
  });

  it('a day with no activity: all false/0', () => {
    expect(missionDayFacts(WEEK, [], 0)).toEqual(fact(WEEK));
  });

  it('ignores events dated another day', () => {
    const events: DomainEvent[] = [{ type: 'workout_finished', date: NEXT_MONDAY, sets: [] }];
    expect(missionDayFacts(WEEK, events, 0).workedOut).toBe(false);
  });
});

describe('missionProgress', () => {
  it('workout_days counts days with a workout (not workouts)', () => {
    expect(missionProgress(workouts3, WEEK, [worked(WEEK), fact('2026-06-02'), worked('2026-06-03')])).toBe(2);
  });

  it('protein_days counts days with protein reached', () => {
    const days = ['2026-06-02', '2026-06-04', '2026-06-06'].map(protein);
    expect(missionProgress(protein5, WEEK, days)).toBe(3);
  });

  it('prs sums PRs detected, including past the daily award cap', () => {
    expect(missionProgress(prs3, WEEK, [fact(WEEK, { prCount: 2 })])).toBe(2);
    expect(missionProgress(prs3, WEEK, [fact(WEEK, { prCount: 2 }), fact('2026-06-03', { prCount: 5 })])).toBe(3);
  });

  it('never goes above target', () => {
    const days = dateRange(WEEK, SUNDAY).map(worked);
    expect(missionProgress(workouts3, WEEK, days)).toBe(3);
    expect(missionProgress(prAny, WEEK, [fact(WEEK, { prCount: 9 })])).toBe(1);
  });

  it('no activity all week (missed days) -> 0', () => {
    expect(missionProgress(workouts3, WEEK, dateRange(WEEK, SUNDAY).map((d) => fact(d)))).toBe(0);
    expect(missionProgress(workouts3, WEEK, [])).toBe(0);
  });

  it('Monday reset: days outside the week (before Monday 00:00, from next Monday 00:00) never count', () => {
    const days = [worked(addDays(WEEK, -1)), worked(WEEK), worked(NEXT_MONDAY), worked(addDays(NEXT_MONDAY, 1))];
    expect(missionProgress(workouts3, WEEK, days)).toBe(1);
    expect(missionProgress(workouts3, NEXT_MONDAY, days)).toBe(2);
  });

  it('local-midnight boundary: Sunday 23:59 counts for the old week, Monday 00:00 for the new', () => {
    const sun = localDateKey(new Date(2026, 5, 7, 23, 59, 59));
    const mon = localDateKey(new Date(2026, 5, 8, 0, 0, 0));
    const days = [worked(sun), worked(mon)];
    expect(missionProgress(workouts3, weekStartOf(sun), days)).toBe(1);
    expect(missionProgress(workouts3, weekStartOf(mon), days)).toBe(1);
    expect(weekStartOf(sun)).toBe(WEEK);
    expect(weekStartOf(mon)).toBe(NEXT_MONDAY);
  });
});

describe('missionCompletedOn', () => {
  it('is the date progress first reaches target', () => {
    const days = [worked(WEEK), worked('2026-06-03'), worked('2026-06-05'), worked('2026-06-06')];
    expect(missionCompletedOn(workouts3, WEEK, days)).toBe('2026-06-05');
  });

  it('works with days given out of order', () => {
    const days = [worked('2026-06-06'), worked('2026-06-03'), worked(WEEK)];
    expect(missionCompletedOn(workouts3, WEEK, days)).toBe('2026-06-06');
  });

  it('prs: one day with several PRs completes a multi-PR target that day', () => {
    expect(missionCompletedOn(prs3, WEEK, [fact('2026-06-02', { prCount: 1 }), fact('2026-06-04', { prCount: 4 })])).toBe(
      '2026-06-04',
    );
  });

  it('not reached by Sunday -> undefined (lapses; next Monday does not finish it)', () => {
    const days = [worked(WEEK), worked(SUNDAY), worked(NEXT_MONDAY)];
    expect(missionCompletedOn(workouts3, WEEK, days)).toBeUndefined();
  });

  it('reached on Sunday (last day of the week) still completes', () => {
    const days = [worked(WEEK), worked('2026-06-03'), worked(SUNDAY)];
    expect(missionCompletedOn(workouts3, WEEK, days)).toBe(SUNDAY);
  });

  it('no activity -> undefined', () => {
    expect(missionCompletedOn(prAny, WEEK, [])).toBeUndefined();
  });
});

describe('sideMissionLine: single payout', () => {
  const assigned = { type: 'side_mission_assigned', weekStart: WEEK, missionId: 'log_3_workouts' } as const;

  it('one side_mission line on the completion date, tuning points, ref = mission id', () => {
    const days = dateRange(WEEK, SUNDAY).map(worked); // target reached day 3, then 4 more days
    expect(sideMissionLine(assigned, days, TUNING)).toEqual({
      date: '2026-06-03',
      source: 'side_mission',
      points: TUNING.points.sideMission,
      ref: 'log_3_workouts',
    });
  });

  it('pays once: progress past target later in the week does not move or repeat the line', () => {
    const early = [worked(WEEK), worked('2026-06-02'), worked('2026-06-03')];
    const all = dateRange(WEEK, SUNDAY).map(worked);
    expect(sideMissionLine(assigned, all, TUNING)).toEqual(sideMissionLine(assigned, early, TUNING));
  });

  it('follows tuning.points.sideMission', () => {
    const t: Tuning = { ...TUNING, points: { ...TUNING.points, sideMission: 200 } };
    const days = [worked(WEEK), worked('2026-06-02'), worked('2026-06-03')];
    expect(sideMissionLine(assigned, days, t)?.points).toBe(200);
  });

  it('not completed or no activity -> no line', () => {
    expect(sideMissionLine(assigned, [worked(WEEK)], TUNING)).toBeUndefined();
    expect(sideMissionLine(assigned, [], TUNING)).toBeUndefined();
  });

  it('a new week is a new mission: completing two weeks pays twice (once each)', () => {
    const next = { ...assigned, weekStart: NEXT_MONDAY };
    const days = [...dateRange(WEEK, SUNDAY), ...dateRange(NEXT_MONDAY, addDays(NEXT_MONDAY, 6))].map(worked);
    expect(sideMissionLine(assigned, days, TUNING)?.date).toBe('2026-06-03');
    expect(sideMissionLine(next, days, TUNING)?.date).toBe('2026-06-10');
  });

  it('unknown mission id (not in tuning) -> no line', () => {
    const days = dateRange(WEEK, SUNDAY).map(worked);
    expect(sideMissionLine({ ...assigned, missionId: 'gone' }, days, TUNING)).toBeUndefined();
  });

  it('scenario W4: pr_anything pays on the PR day (2 PRs, day 26)', () => {
    const w4 = '2026-06-22';
    const days = [worked(w4), fact('2026-06-23'), worked('2026-06-24'), fact('2026-06-25'), fact('2026-06-26', { workedOut: true, prCount: 2 })];
    expect(sideMissionLine({ type: 'side_mission_assigned', weekStart: w4, missionId: 'pr_anything' }, days, TUNING)).toEqual({
      date: '2026-06-26',
      source: 'side_mission',
      points: 150,
      ref: 'pr_anything',
    });
  });
});
