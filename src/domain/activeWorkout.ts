// The in-progress workout (Log, M2) and the workout_finished event it becomes. Pure: the clock
// and id generator are arguments. Every edit returns a new object; inputs are never mutated.

import { NEW_EXERCISE_SETS } from '../config/tuning';
import { TEMPLATES, type Template } from '../data/templates';
import { localDateKey } from './dates';
import type { DomainEvent, WorkoutFinishedEvent, WorkoutSet } from './types';

/** One set row. Blank fields are null. Weight in kg. */
export interface ActiveSet {
  readonly id: string;
  readonly weightKg: number | null;
  readonly reps: number | null;
  readonly completed: boolean;
}

/** One exercise row (the same exercise may appear in two rows; ids tell them apart). */
export interface ActiveExercise {
  readonly id: string;
  readonly exerciseId: string;
  readonly sets: readonly ActiveSet[];
}

export interface ActiveWorkout {
  readonly id: string;
  readonly name: string;
  /** ISO instant. */
  readonly startedAt: string;
  readonly templateId?: string;
  readonly templateDayId?: string;
  readonly exercises: readonly ActiveExercise[];
}

export type MakeId = () => string;

export type SetPatch = { readonly weightKg?: number | null; readonly reps?: number | null };

const DEFAULT_NAME = 'Workout';

const emptySet = (makeId: MakeId): ActiveSet => ({ id: makeId(), weightKg: null, reps: null, completed: false });

export function startEmpty(startedAt: Date, makeId: MakeId, name: string = DEFAULT_NAME): ActiveWorkout {
  return { id: makeId(), name, startedAt: startedAt.toISOString(), exercises: [] };
}

/**
 * A template day (built-in, or a user template from `templates`): its exercises, each with that
 * day's number of empty set rows. Throws on unknown ids.
 */
export function startFromTemplate(
  templateId: string,
  dayId: string,
  startedAt: Date,
  makeId: MakeId,
  templates: readonly Template[] = TEMPLATES,
): ActiveWorkout {
  const template = templates.find((t) => t.id === templateId);
  const day = template?.days.find((d) => d.id === dayId);
  if (!template || !day) throw new Error(`Unknown template day: ${templateId}/${dayId}`);
  const id = makeId();
  return {
    id,
    name: day.name,
    startedAt: startedAt.toISOString(),
    templateId,
    templateDayId: dayId,
    exercises: day.exercises.map((ex) => ({
      id: makeId(),
      exerciseId: ex.exerciseId,
      sets: Array.from({ length: ex.sets }, () => emptySet(makeId)),
    })),
  };
}

/**
 * Repeat the most recent finished workout (last in log order): same name and exercises (in
 * order of first appearance), each set pre-filled with its numbers, none completed. Null when
 * nothing was ever finished.
 */
export function startRepeatLast(events: readonly DomainEvent[], startedAt: Date, makeId: MakeId): ActiveWorkout | null {
  let last: WorkoutFinishedEvent | undefined;
  for (let i = events.length - 1; i >= 0 && !last; i--) {
    const e = events[i];
    if (e.type === 'workout_finished') last = e;
  }
  if (!last) return null;
  const byExercise = new Map<string, WorkoutSet[]>();
  for (const s of last.sets) {
    const list = byExercise.get(s.exerciseId);
    if (list) list.push(s);
    else byExercise.set(s.exerciseId, [s]);
  }
  const base = startEmpty(startedAt, makeId, last.name ?? DEFAULT_NAME);
  return {
    ...base,
    ...(last.templateId !== undefined ? { templateId: last.templateId } : {}),
    ...(last.templateDayId !== undefined ? { templateDayId: last.templateDayId } : {}),
    exercises: [...byExercise].map(([exerciseId, sets]) => ({
      id: makeId(),
      exerciseId,
      sets: sets.map((s) => ({ id: makeId(), weightKg: s.weightKg, reps: s.reps, completed: false })),
    })),
  };
}

export function addExercise(w: ActiveWorkout, exerciseId: string, makeId: MakeId): ActiveWorkout {
  const row: ActiveExercise = {
    id: makeId(),
    exerciseId,
    sets: Array.from({ length: NEW_EXERCISE_SETS }, () => emptySet(makeId)),
  };
  return { ...w, exercises: [...w.exercises, row] };
}

export function removeExercise(w: ActiveWorkout, rowId: string): ActiveWorkout {
  return { ...w, exercises: w.exercises.filter((e) => e.id !== rowId) };
}

const mapRow = (w: ActiveWorkout, rowId: string, f: (row: ActiveExercise) => ActiveExercise): ActiveWorkout => {
  if (!w.exercises.some((e) => e.id === rowId)) return w;
  return { ...w, exercises: w.exercises.map((e) => (e.id === rowId ? f(e) : e)) };
};

const mapSet = (w: ActiveWorkout, rowId: string, setId: string, f: (s: ActiveSet) => ActiveSet): ActiveWorkout => {
  const row = w.exercises.find((e) => e.id === rowId);
  if (!row || !row.sets.some((s) => s.id === setId)) return w;
  return mapRow(w, rowId, (r) => ({ ...r, sets: r.sets.map((s) => (s.id === setId ? f(s) : s)) }));
};

/** Add a set row copying the previous row's numbers (blank if none), not completed. */
export function addSet(w: ActiveWorkout, rowId: string, makeId: MakeId): ActiveWorkout {
  return mapRow(w, rowId, (r) => {
    const prev = r.sets[r.sets.length - 1];
    const set: ActiveSet = prev
      ? { id: makeId(), weightKg: prev.weightKg, reps: prev.reps, completed: false }
      : emptySet(makeId);
    return { ...r, sets: [...r.sets, set] };
  });
}

export function removeSet(w: ActiveWorkout, rowId: string, setId: string): ActiveWorkout {
  return mapRow(w, rowId, (r) => ({ ...r, sets: r.sets.filter((s) => s.id !== setId) }));
}

const cleanWeight = (v: number | null): number | null => (v === null || !Number.isFinite(v) || v < 0 ? null : v);
const cleanReps = (v: number | null): number | null =>
  v === null || !Number.isFinite(v) || v < 0 ? null : Math.floor(v);

/** Set weight and/or reps. Negative or non-finite becomes blank (null); reps are floored. */
export function editSet(w: ActiveWorkout, rowId: string, setId: string, patch: SetPatch): ActiveWorkout {
  return mapSet(w, rowId, setId, (s) => ({
    ...s,
    ...(patch.weightKg !== undefined ? { weightKg: cleanWeight(patch.weightKg) } : {}),
    ...(patch.reps !== undefined ? { reps: cleanReps(patch.reps) } : {}),
  }));
}

export function setCompleted(w: ActiveWorkout, rowId: string, setId: string, completed: boolean): ActiveWorkout {
  return mapSet(w, rowId, setId, (s) => ({ ...s, completed }));
}

/** The sets that count: completed, at least 1 rep. A blank weight counts as 0 kg (bodyweight). */
export function completedSets(w: ActiveWorkout): WorkoutSet[] {
  const out: WorkoutSet[] = [];
  for (const row of w.exercises) {
    for (const s of row.sets) {
      if (s.completed && s.reps !== null && s.reps >= 1) {
        out.push({ exerciseId: row.exerciseId, weightKg: s.weightKg ?? 0, reps: s.reps });
      }
    }
  }
  return out;
}

/** The event saved at finish. Its date is the local date of `finishedAt`. */
export function buildWorkoutEvent(w: ActiveWorkout, finishedAt: Date): WorkoutFinishedEvent {
  return {
    type: 'workout_finished',
    date: localDateKey(finishedAt),
    sets: completedSets(w),
    id: w.id,
    name: w.name,
    startedAt: w.startedAt,
    finishedAt: finishedAt.toISOString(),
    ...(w.templateId !== undefined ? { templateId: w.templateId } : {}),
    ...(w.templateDayId !== undefined ? { templateDayId: w.templateDayId } : {}),
  };
}
