import { localDateKey } from '../dates';
import {
  exerciseSeries,
  loggedExercises,
  monthGrid,
  monthOf,
  prHistory,
  shiftMonth,
  workoutsByDate,
} from '../history';
import { epley1RM } from '../prs';
import type { DomainEvent, InitialState, WorkoutFinishedEvent, WorkoutSet } from '../types';
import { workoutSummary } from '../workoutHistory';
import { TUNING } from '../../config/tuning';

const set = (exerciseId: string, weightKg: number, reps: number): WorkoutSet => ({ exerciseId, weightKg, reps });
const workout = (id: string, date: string, sets: WorkoutSet[]): WorkoutFinishedEvent => ({
  type: 'workout_finished',
  date,
  sets,
  id,
  name: id,
});
/** A workout finished at a local instant: its date is that instant's local date (as the Log writes it). */
const finishedAt = (id: string, at: Date, sets: WorkoutSet[]): WorkoutFinishedEvent => ({
  ...workout(id, localDateKey(at), sets),
  finishedAt: at.toISOString(),
});

describe('monthOf / shiftMonth', () => {
  it('takes the month of the local date, across local midnight at a month end', () => {
    expect(monthOf(new Date(2026, 5, 30, 23, 59))).toEqual({ year: 2026, month: 6 });
    expect(monthOf(new Date(2026, 6, 1, 0, 1))).toEqual({ year: 2026, month: 7 });
    expect(monthOf(new Date(2026, 11, 31, 23, 59))).toEqual({ year: 2026, month: 12 });
    expect(monthOf(new Date(2027, 0, 1, 0, 1))).toEqual({ year: 2027, month: 1 });
  });

  it('steps months across year ends both ways', () => {
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth({ year: 2026, month: 6 }, -18)).toEqual({ year: 2024, month: 12 });
    expect(shiftMonth({ year: 2026, month: 6 }, 0)).toEqual({ year: 2026, month: 6 });
  });
});

describe('monthGrid', () => {
  it('June 2026: Monday-first weeks, blanks outside the month', () => {
    // 2026-06-01 is a Monday; June has 30 days, ending on a Tuesday.
    const g = monthGrid({ year: 2026, month: 6 });
    expect(g).toHaveLength(5);
    for (const week of g) expect(week).toHaveLength(7);
    expect(g[0][0]).toBe('2026-06-01');
    expect(g[4][1]).toBe('2026-06-30');
    expect(g[4].slice(2)).toEqual([null, null, null, null, null]);
    expect(g.flat().filter((d) => d !== null)).toHaveLength(30);
  });

  it('a month starting on Sunday has six leading blanks', () => {
    // 2026-02-01 is a Sunday; February 2026 has 28 days.
    const g = monthGrid({ year: 2026, month: 2 });
    expect(g[0].slice(0, 6)).toEqual([null, null, null, null, null, null]);
    expect(g[0][6]).toBe('2026-02-01');
    const days = g.flat().filter((d): d is string => d !== null);
    expect(days).toHaveLength(28);
    expect(days[days.length - 1]).toBe('2026-02-28');
  });

  it('leap February has 29 days', () => {
    const days = monthGrid({ year: 2028, month: 2 }).flat().filter((d) => d !== null);
    expect(days).toHaveLength(29);
  });
});

describe('workoutsByDate', () => {
  it('a workout finished at 23:59 and one at 00:01 land on different days', () => {
    const late = finishedAt('late', new Date(2026, 5, 1, 23, 59), [set('bench_press', 60, 5)]);
    const early = finishedAt('early', new Date(2026, 5, 2, 0, 1), [set('bench_press', 60, 5)]);
    const byDate = workoutsByDate([late, early]);
    expect([...byDate.keys()]).toEqual(['2026-06-01', '2026-06-02']);
    expect(byDate.get('2026-06-01')!.map((w) => w.id)).toEqual(['late']);
    expect(byDate.get('2026-06-02')!.map((w) => w.id)).toEqual(['early']);
  });

  it('keeps log order within a day and ignores other events', () => {
    const events: DomainEvent[] = [
      { type: 'quest_set_saved', date: '2026-06-01', questIds: [] },
      workout('a', '2026-06-01', []),
      { type: 'protein_target_reached', date: '2026-06-01' },
      workout('b', '2026-06-01', [set('squat', 100, 5)]),
    ];
    const byDate = workoutsByDate(events);
    expect([...byDate.keys()]).toEqual(['2026-06-01']);
    expect(byDate.get('2026-06-01')!.map((w) => w.id)).toEqual(['a', 'b']);
  });
});

describe('loggedExercises', () => {
  it('ids in order of first appearance, no repeats', () => {
    const events = [
      workout('a', '2026-06-01', [set('bench_press', 60, 5), set('squat', 100, 5), set('bench_press', 60, 5)]),
      workout('b', '2026-06-03', [set('deadlift', 120, 5), set('squat', 100, 5)]),
    ];
    expect(loggedExercises(events)).toEqual(['bench_press', 'squat', 'deadlift']);
    expect(loggedExercises([])).toEqual([]);
  });
});

describe('exerciseSeries', () => {
  it('one point per session: the session best e1RM, oldest first', () => {
    const events = [
      workout('w1', '2026-06-01', [set('bench_press', 60, 8), set('bench_press', 65, 5), set('squat', 100, 5)]),
      workout('w2', '2026-06-02', [set('squat', 105, 5)]),
      workout('w3', '2026-06-03', [set('bench_press', 70, 5)]),
    ];
    expect(exerciseSeries(events, 'bench_press')).toEqual([
      { date: '2026-06-01', workoutId: 'w1', bestE1RMKg: epley1RM(60, 8) }, // 60 x 8 (76.0) beats 65 x 5 (75.8)
      { date: '2026-06-03', workoutId: 'w3', bestE1RMKg: epley1RM(70, 5) },
    ]);
    expect(exerciseSeries(events, 'deadlift')).toEqual([]);
  });

  it('orders by date, then log order, even if logged out of date order', () => {
    const events = [
      workout('later', '2026-06-05', [set('squat', 110, 5)]),
      workout('earlier', '2026-06-02', [set('squat', 100, 5)]),
      workout('same-day-2', '2026-06-05', [set('squat', 115, 3)]),
    ];
    expect(exerciseSeries(events, 'squat').map((p) => p.workoutId)).toEqual(['earlier', 'later', 'same-day-2']);
  });

  it('23:59 and 00:01 sessions are two points on two dates', () => {
    const events = [
      finishedAt('late', new Date(2026, 5, 1, 23, 59), [set('bench_press', 60, 5)]),
      finishedAt('early', new Date(2026, 5, 2, 0, 1), [set('bench_press', 62.5, 5)]),
    ];
    expect(exerciseSeries(events, 'bench_press').map((p) => p.date)).toEqual(['2026-06-01', '2026-06-02']);
  });

  it('skips sessions where every set of the exercise is invalid (0 reps)', () => {
    const events = [workout('w1', '2026-06-01', [set('bench_press', 60, 0)]), workout('w2', '2026-06-02', [set('bench_press', 60, 5)])];
    expect(exerciseSeries(events, 'bench_press').map((p) => p.workoutId)).toEqual(['w2']);
  });
});

describe('prHistory', () => {
  const init: InitialState = { trainingDays: [1, 3, 5], startDate: '2026-06-01' };

  it('first session is a baseline; later bests are PRs; newest first with the best set', () => {
    const events = [
      workout('w1', '2026-06-01', [set('bench_press', 60, 5), set('squat', 100, 5)]),
      workout('w2', '2026-06-03', [set('bench_press', 65, 5), set('bench_press', 62.5, 8), set('squat', 90, 5)]),
      workout('w3', '2026-06-05', [set('squat', 110, 5), set('bench_press', 60, 5)]),
    ];
    const prs = prHistory(events, init);
    expect(prs).toEqual([
      { date: '2026-06-05', workoutId: 'w3', exerciseId: 'squat', set: set('squat', 110, 5), e1RMKg: epley1RM(110, 5) },
      {
        date: '2026-06-03',
        workoutId: 'w2',
        exerciseId: 'bench_press',
        set: set('bench_press', 62.5, 8), // 62.5 x 8 (79.2) beats 65 x 5 (75.8)
        e1RMKg: epley1RM(62.5, 8),
      },
    ]);
  });

  it('agrees with the workout summary for every workout', () => {
    const events = [
      workout('w1', '2026-06-01', [set('bench_press', 60, 5)]),
      workout('w2', '2026-06-01', [set('bench_press', 61, 5)]),
      workout('w3', '2026-06-02', [set('bench_press', 61, 5), set('squat', 80, 5)]),
      workout('w4', '2026-06-03', [set('bench_press', 70, 3), set('squat', 85, 5)]),
    ];
    const prs = prHistory(events, init);
    for (const id of ['w1', 'w2', 'w3', 'w4']) {
      const fromSummary = workoutSummary(events, id, init, TUNING)!.prs;
      const fromHistory = prs.filter((p) => p.workoutId === id).map((p) => p.exerciseId);
      expect([...fromHistory].sort()).toEqual([...fromSummary].sort());
    }
  });

  it('PR days follow local dates: 23:59 baseline, 00:01 heavier = PR dated the next day', () => {
    const events = [
      finishedAt('late', new Date(2026, 5, 1, 23, 59), [set('bench_press', 60, 5)]),
      finishedAt('early', new Date(2026, 5, 2, 0, 1), [set('bench_press', 65, 5)]),
    ];
    expect(prHistory(events, init).map((p) => [p.date, p.workoutId])).toEqual([['2026-06-02', 'early']]);
  });

  it('ignores workouts before the replay start, like replay', () => {
    const events = [
      workout('old', '2026-05-30', [set('bench_press', 200, 5)]),
      workout('w1', '2026-06-01', [set('bench_press', 60, 5)]),
      workout('w2', '2026-06-02', [set('bench_press', 65, 5)]),
    ];
    expect(prHistory(events, init).map((p) => p.workoutId)).toEqual(['w2']);
  });
});
