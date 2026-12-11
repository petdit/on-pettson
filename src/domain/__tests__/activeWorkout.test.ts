import { DEFAULT_SETS_PER_EXERCISE } from '../../config/tuning';
import { TEMPLATES } from '../../data/templates';
import {
  addExercise,
  addSet,
  buildWorkoutEvent,
  completedSets,
  editSet,
  removeExercise,
  removeSet,
  setCompleted,
  startEmpty,
  startFromTemplate,
  startRepeatLast,
  type ActiveWorkout,
} from '../activeWorkout';
import type { DomainEvent, WorkoutFinishedEvent } from '../types';

const ids = (): (() => string) => {
  let n = 0;
  return () => `id${++n}`;
};

// 2026-06-01 is a Monday.
const T0 = new Date(2026, 5, 1, 18, 0, 0);

describe('starting a workout', () => {
  it('startEmpty: no exercises, startedAt from the clock argument', () => {
    const w = startEmpty(T0, ids());
    expect(w.exercises).toEqual([]);
    expect(w.startedAt).toBe(T0.toISOString());
    expect(w.name).toBe('Workout');
    expect(w.id).toBe('id1');
  });

  it('startFromTemplate: the template day exercises, each with its empty set rows', () => {
    const w = startFromTemplate('ppl', 'push', T0, ids());
    const push = TEMPLATES[0].days[0];
    expect(w.name).toBe('Push');
    expect(w.templateId).toBe('ppl');
    expect(w.templateDayId).toBe('push');
    expect(w.exercises.map((e) => e.exerciseId)).toEqual(push.exercises.map((e) => e.exerciseId));
    for (const e of w.exercises) {
      expect(e.sets).toHaveLength(DEFAULT_SETS_PER_EXERCISE);
      for (const s of e.sets) expect(s).toMatchObject({ weightKg: null, reps: null, completed: false });
    }
    // Every row and set id is unique.
    const all = [w.id, ...w.exercises.flatMap((e) => [e.id, ...e.sets.map((s) => s.id)])];
    expect(new Set(all).size).toBe(all.length);
  });

  it('startFromTemplate: unknown template or day throws', () => {
    expect(() => startFromTemplate('nope', 'push', T0, ids())).toThrow();
    expect(() => startFromTemplate('ppl', 'nope', T0, ids())).toThrow();
  });

  it('startRepeatLast: null with no finished workout', () => {
    expect(startRepeatLast([], T0, ids())).toBeNull();
  });

  it('startRepeatLast: the most recent workout, same exercises and numbers, nothing completed', () => {
    const events: DomainEvent[] = [
      { type: 'workout_finished', date: '2026-05-29', sets: [{ exerciseId: 'deadlift', weightKg: 100, reps: 5 }], name: 'Old' },
      { type: 'quest_set_saved', date: '2026-05-30', questIds: ['a'] },
      {
        type: 'workout_finished',
        date: '2026-05-30',
        name: 'Push',
        sets: [
          { exerciseId: 'bench_press', weightKg: 60, reps: 8 },
          { exerciseId: 'lateral_raise', weightKg: 8, reps: 12 },
          { exerciseId: 'bench_press', weightKg: 62.5, reps: 6 },
        ],
      },
    ];
    const w = startRepeatLast(events, T0, ids());
    expect(w).not.toBeNull();
    expect(w!.name).toBe('Push');
    expect(w!.startedAt).toBe(T0.toISOString());
    expect(w!.exercises.map((e) => e.exerciseId)).toEqual(['bench_press', 'lateral_raise']);
    expect(w!.exercises[0].sets.map((s) => [s.weightKg, s.reps, s.completed])).toEqual([
      [60, 8, false],
      [62.5, 6, false],
    ]);
  });
});

describe('editing a workout', () => {
  const base = (): { w: ActiveWorkout; id: () => string } => {
    const id = ids();
    return { w: startEmpty(T0, id), id };
  };

  it('addExercise adds a row with one empty set; removeExercise drops it', () => {
    const { w, id } = base();
    const a = addExercise(w, 'bench_press', id);
    expect(a.exercises).toHaveLength(1);
    expect(a.exercises[0].exerciseId).toBe('bench_press');
    expect(a.exercises[0].sets).toHaveLength(1);
    expect(removeExercise(a, a.exercises[0].id).exercises).toEqual([]);
    expect(w.exercises).toEqual([]); // inputs are not mutated
  });

  it('addSet copies the previous set numbers, not its completion; removeSet drops one', () => {
    const { w, id } = base();
    let a = addExercise(w, 'bench_press', id);
    const row = a.exercises[0].id;
    a = editSet(a, row, a.exercises[0].sets[0].id, { weightKg: 60, reps: 8 });
    a = setCompleted(a, row, a.exercises[0].sets[0].id, true);
    a = addSet(a, row, id);
    expect(a.exercises[0].sets[1]).toMatchObject({ weightKg: 60, reps: 8, completed: false });
    a = removeSet(a, row, a.exercises[0].sets[0].id);
    expect(a.exercises[0].sets).toHaveLength(1);
  });

  it('editSet: negative or non-finite numbers become blank; reps are whole numbers', () => {
    const { w, id } = base();
    let a = addExercise(w, 'bench_press', id);
    const row = a.exercises[0].id;
    const set = a.exercises[0].sets[0].id;
    a = editSet(a, row, set, { weightKg: -5, reps: Number.NaN });
    expect(a.exercises[0].sets[0]).toMatchObject({ weightKg: null, reps: null });
    a = editSet(a, row, set, { reps: 7.6 });
    expect(a.exercises[0].sets[0].reps).toBe(7);
    a = editSet(a, row, set, { weightKg: 42.5 });
    expect(a.exercises[0].sets[0]).toMatchObject({ weightKg: 42.5, reps: 7 }); // patch keeps the other field
  });

  it('unknown row or set ids leave the workout unchanged', () => {
    const { w, id } = base();
    const a = addExercise(w, 'bench_press', id);
    expect(setCompleted(a, 'nope', 'nope', true)).toEqual(a);
    expect(editSet(a, a.exercises[0].id, 'nope', { reps: 3 })).toEqual(a);
  });
});

describe('finishing a workout', () => {
  const logged = (): ActiveWorkout => {
    const id = ids();
    let w = startFromTemplate('ppl', 'push', T0, id);
    const bench = w.exercises[0];
    w = editSet(w, bench.id, bench.sets[0].id, { weightKg: 60, reps: 8 });
    w = setCompleted(w, bench.id, bench.sets[0].id, true);
    w = editSet(w, bench.id, bench.sets[1].id, { weightKg: 65, reps: 5 });
    w = setCompleted(w, bench.id, bench.sets[1].id, true);
    w = editSet(w, bench.id, bench.sets[2].id, { weightKg: 70, reps: 3 }); // not completed
    const ohp = w.exercises[1];
    w = setCompleted(w, ohp.id, ohp.sets[0].id, true); // completed with blank reps: dropped
    const lat = w.exercises[3];
    w = editSet(w, lat.id, lat.sets[0].id, { reps: 10 }); // blank weight = bodyweight, 0 kg
    w = setCompleted(w, lat.id, lat.sets[0].id, true);
    return w;
  };

  it('completedSets: only completed sets with at least 1 rep; blank weight is 0 kg', () => {
    expect(completedSets(logged())).toEqual([
      { exerciseId: 'bench_press', weightKg: 60, reps: 8 },
      { exerciseId: 'bench_press', weightKg: 65, reps: 5 },
      { exerciseId: 'lateral_raise', weightKg: 0, reps: 10 },
    ]);
  });

  it('buildWorkoutEvent: date is the local date of the finish, times as ISO instants', () => {
    const w = logged();
    const end = new Date(2026, 5, 1, 19, 5, 0);
    const e: WorkoutFinishedEvent = buildWorkoutEvent(w, end);
    expect(e).toEqual({
      type: 'workout_finished',
      date: '2026-06-01',
      sets: completedSets(w),
      id: w.id,
      name: 'Push',
      startedAt: T0.toISOString(),
      finishedAt: end.toISOString(),
      templateId: 'ppl',
      templateDayId: 'push',
    });
  });

  it('buildWorkoutEvent at the local-midnight boundary: 23:59:59 vs 00:00:00 the next day', () => {
    const w = logged();
    expect(buildWorkoutEvent(w, new Date(2026, 5, 1, 23, 59, 59)).date).toBe('2026-06-01');
    expect(buildWorkoutEvent(w, new Date(2026, 5, 2, 0, 0, 0)).date).toBe('2026-06-02');
  });

  it('an empty workout has no completed sets and no template fields in its event', () => {
    const e = buildWorkoutEvent(startEmpty(T0, ids()), T0);
    expect(e.sets).toEqual([]);
    expect('templateId' in e).toBe(false);
  });
});
