import { TUNING } from '../../config/tuning';
import type { DomainEvent, InitialState, WorkoutFinishedEvent, WorkoutSet } from '../types';
import {
  appInitialState,
  lastSessionSets,
  pointsHistory,
  recentWorkouts,
  workoutDurationMs,
  workoutSummary,
  workoutVolumeKg,
} from '../workoutHistory';
import { replay } from '../replay';

const P = TUNING.points;
// 2026-06-01 is a Monday; Mon/Wed/Fri are training days.
const MON = '2026-06-01';
const TUE = '2026-06-02';
const WED = '2026-06-03';
const init: InitialState = { trainingDays: [1, 3, 5], startDate: MON };

const set = (exerciseId: string, weightKg: number, reps: number): WorkoutSet => ({ exerciseId, weightKg, reps });
const workout = (id: string, date: string, sets: WorkoutSet[], start?: Date, end?: Date): WorkoutFinishedEvent => ({
  type: 'workout_finished',
  date,
  sets,
  id,
  name: id,
  ...(start ? { startedAt: start.toISOString() } : {}),
  ...(end ? { finishedAt: end.toISOString() } : {}),
});
const qs = (date: string, questIds: string[]): DomainEvent => ({ type: 'quest_set_saved', date, questIds });

describe('volume and duration', () => {
  it('volume = sum of weight x reps', () => {
    expect(workoutVolumeKg([set('a', 60, 8), set('a', 65, 5), set('b', 0, 10)])).toBe(60 * 8 + 65 * 5);
    expect(workoutVolumeKg([])).toBe(0);
  });

  it('duration = finishedAt - startedAt, across local midnight too', () => {
    const w = workout('w', TUE, [], new Date(2026, 5, 1, 23, 30, 0), new Date(2026, 5, 2, 0, 15, 0));
    expect(workoutDurationMs(w)).toBe(45 * 60 * 1000);
  });

  it('duration is null when a time is missing (an M1-style event)', () => {
    expect(workoutDurationMs({ type: 'workout_finished', date: MON, sets: [] })).toBeNull();
  });
});

describe('lastSessionSets', () => {
  const events: DomainEvent[] = [
    workout('w1', MON, [set('bench_press', 60, 8), set('squat', 100, 5), set('bench_press', 60, 7)]),
    qs(WED, ['log_workout']),
    workout('w2', WED, [set('squat', 105, 5)]),
    workout('w3', WED, [set('bench_press', 62.5, 6)]),
  ];

  it('the most recent finished workout containing the exercise, only that exercise sets, in order', () => {
    expect(lastSessionSets(events, 'squat')).toEqual([set('squat', 105, 5)]);
    expect(lastSessionSets(events, 'bench_press')).toEqual([set('bench_press', 62.5, 6)]);
  });

  it('before a given workout: only earlier workouts count', () => {
    expect(lastSessionSets(events, 'bench_press', 'w3')).toEqual([set('bench_press', 60, 8), set('bench_press', 60, 7)]);
    expect(lastSessionSets(events, 'bench_press', 'w1')).toBeNull();
  });

  it('null for an exercise never logged', () => {
    expect(lastSessionSets(events, 'deadlift')).toBeNull();
  });
});

describe('recentWorkouts', () => {
  it('newest first, limited, with volume and counts', () => {
    const events: DomainEvent[] = [
      workout('w1', MON, [set('a', 10, 10)]),
      qs(WED, ['x']),
      workout('w2', WED, [set('a', 20, 5), set('b', 30, 2)], new Date(2026, 5, 3, 18, 0), new Date(2026, 5, 3, 19, 0)),
    ];
    const r = recentWorkouts(events, 5);
    expect(r.map((x) => x.id)).toEqual(['w2', 'w1']);
    expect(r[0]).toEqual({
      id: 'w2',
      date: WED,
      name: 'w2',
      exerciseCount: 2,
      setCount: 2,
      volumeKg: 160,
      durationMs: 3_600_000,
    });
    expect(recentWorkouts(events, 1).map((x) => x.id)).toEqual(['w2']);
  });
});

describe('workoutSummary', () => {
  it('first session: volume, no PR, workout 30 + log_workout quest 10', () => {
    const events: DomainEvent[] = [
      qs(MON, ['log_workout', 'a', 'b']),
      workout('w1', MON, [set('bench_press', 60, 8), set('bench_press', 65, 5)], new Date(2026, 5, 1, 18), new Date(2026, 5, 1, 18, 50)),
    ];
    const s = workoutSummary(events, 'w1', init, TUNING)!;
    expect(s.volumeKg).toBe(60 * 8 + 65 * 5);
    expect(s.durationMs).toBe(50 * 60 * 1000);
    expect(s.prs).toEqual([]);
    expect(s.points).toEqual([
      { date: MON, source: 'workout', points: P.workout },
      { date: MON, source: 'quest', points: P.quest, ref: 'log_workout' },
    ]);
    expect(s.totalPoints).toBe(P.workout + P.quest);
  });

  it('second workout the same day: no workout line, no second quest line', () => {
    const events: DomainEvent[] = [
      qs(MON, ['log_workout', 'a', 'b']),
      workout('w1', MON, [set('bench_press', 60, 8)]),
      workout('w2', MON, [set('squat', 100, 5)]),
    ];
    const s = workoutSummary(events, 'w2', init, TUNING)!;
    expect(s.points).toEqual([]);
    expect(s.totalPoints).toBe(0);
  });

  it('a later heavier session is a PR with a 50 line', () => {
    const events: DomainEvent[] = [
      qs(MON, ['log_workout', 'a', 'b']),
      workout('w1', MON, [set('bench_press', 60, 8)]),
      qs(WED, ['log_workout', 'a', 'b']),
      workout('w2', WED, [set('bench_press', 70, 8), set('squat', 100, 5)]),
    ];
    const s = workoutSummary(events, 'w2', init, TUNING)!;
    expect(s.prs).toEqual(['bench_press']); // squat is a baseline
    expect(s.points.filter((l) => l.source === 'pr')).toEqual([{ date: WED, source: 'pr', points: P.pr, ref: 'bench_press' }]);
  });

  it('PRs past the daily award cap are listed but earn no line', () => {
    const exercises = ['a', 'b', 'c', 'd', 'e'];
    const events: DomainEvent[] = [
      workout('w1', MON, exercises.map((x) => set(x, 50, 5))),
      workout('w2', WED, exercises.map((x) => set(x, 60, 5))),
    ];
    const s = workoutSummary(events, 'w2', init, TUNING)!;
    expect(s.prs).toEqual(exercises);
    expect(s.points.filter((l) => l.source === 'pr')).toHaveLength(TUNING.prAwardsPerDay);
  });

  it('points are those at the time of the finish: later events do not leak in', () => {
    const events: DomainEvent[] = [
      qs(MON, ['log_workout', 'a', 'b']),
      workout('w1', MON, [set('bench_press', 60, 8)]),
      { type: 'quest_completed', date: MON, questId: 'a', via: 'tap' },
    ];
    expect(workoutSummary(events, 'w1', init, TUNING)!.totalPoints).toBe(P.workout + P.quest);
  });

  it('null for an unknown workout id', () => {
    expect(workoutSummary([], 'nope', init, TUNING)).toBeNull();
  });
});

describe('pointsHistory', () => {
  it('every ledger line, newest first', () => {
    const events: DomainEvent[] = [
      qs(MON, ['log_workout', 'a', 'b']),
      workout('w1', MON, [set('bench_press', 60, 8)]),
      qs(WED, ['log_workout', 'a', 'b']),
      workout('w2', WED, [set('bench_press', 70, 8)]),
    ];
    expect(pointsHistory(replay(events, init, TUNING))).toEqual([
      { date: WED, source: 'pr', points: P.pr, ref: 'bench_press' },
      { date: WED, source: 'quest', points: P.quest, ref: 'log_workout' },
      { date: WED, source: 'workout', points: P.workout },
      { date: MON, source: 'quest', points: P.quest, ref: 'log_workout' },
      { date: MON, source: 'workout', points: P.workout },
    ]);
  });
});

describe('appInitialState', () => {
  it('startDate = install date when nothing earlier is logged', () => {
    expect(appInitialState([qs(WED, ['a'])], TUE, [1, 3, 5])).toEqual({ trainingDays: [1, 3, 5], startDate: TUE });
  });

  it('startDate = earliest event date when events predate the install date (seeded data)', () => {
    expect(appInitialState([qs(MON, ['a'])], WED, [1, 3, 5])!.startDate).toBe(MON);
  });

  it('a side mission dated the install week Monday does not move startDate back', () => {
    const events: DomainEvent[] = [{ type: 'side_mission_assigned', weekStart: MON, missionId: 'pr_anything' }, qs(WED, ['a'])];
    expect(appInitialState(events, WED, [1, 3, 5])!.startDate).toBe(WED);
  });

  it('null with no install date and no events', () => {
    expect(appInitialState([], null, [1, 3, 5])).toBeNull();
  });
});
