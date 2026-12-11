// Read-side helpers over the event log for the Log and Profile screens (M2). Pure.
// Log order (array order) is the order things happened: the app only appends.

import type { Tuning, Weekday } from '../config/tuning';
import { detectPRs, type ExerciseBests } from './prs';
import { replay } from './replay';
import type { DomainEvent, InitialState, LedgerLine, LocalDate, ReplayResult, WorkoutFinishedEvent, WorkoutSet } from './types';

/** Sum of weight x reps. */
export function workoutVolumeKg(sets: readonly WorkoutSet[]): number {
  return sets.reduce((acc, s) => acc + s.weightKg * s.reps, 0);
}

/** finishedAt - startedAt in ms (never negative), or null when either time is missing or bad. */
export function workoutDurationMs(w: WorkoutFinishedEvent): number | null {
  if (!w.startedAt || !w.finishedAt) return null;
  const ms = Date.parse(w.finishedAt) - Date.parse(w.startedAt);
  return Number.isFinite(ms) ? Math.max(0, ms) : null;
}

const indexOfWorkout = (events: readonly DomainEvent[], workoutId: string): number =>
  events.findIndex((e) => e.type === 'workout_finished' && e.id === workoutId);

/**
 * The sets of `exerciseId` in the most recent finished workout containing it, in logged order.
 * `beforeWorkoutId`: only workouts logged before that one count (for a past workout's view).
 * Null when no such workout exists (or the given id is unknown).
 */
export function lastSessionSets(
  events: readonly DomainEvent[],
  exerciseId: string,
  beforeWorkoutId?: string,
): WorkoutSet[] | null {
  const end = beforeWorkoutId === undefined ? events.length : indexOfWorkout(events, beforeWorkoutId);
  for (let i = end - 1; i >= 0; i--) {
    const e = events[i];
    if (e.type !== 'workout_finished') continue;
    const sets = e.sets.filter((s) => s.exerciseId === exerciseId);
    if (sets.length > 0) return sets;
  }
  return null;
}

export interface RecentWorkout {
  /** The event id, or `#<log index>` for an event without one. */
  readonly id: string;
  readonly date: LocalDate;
  readonly name: string;
  readonly exerciseCount: number;
  readonly setCount: number;
  readonly volumeKg: number;
  readonly durationMs: number | null;
}

/** Finished workouts, newest first, at most `limit`. */
export function recentWorkouts(events: readonly DomainEvent[], limit: number): RecentWorkout[] {
  const out: RecentWorkout[] = [];
  for (let i = events.length - 1; i >= 0 && out.length < limit; i--) {
    const e = events[i];
    if (e.type !== 'workout_finished') continue;
    out.push({
      id: e.id ?? `#${i}`,
      date: e.date,
      name: e.name ?? 'Workout',
      exerciseCount: new Set(e.sets.map((s) => s.exerciseId)).size,
      setCount: e.sets.length,
      volumeKg: workoutVolumeKg(e.sets),
      durationMs: workoutDurationMs(e),
    });
  }
  return out;
}

export interface WorkoutSummary {
  readonly workout: WorkoutFinishedEvent;
  readonly volumeKg: number;
  readonly durationMs: number | null;
  /** Exercises that set a PR this session (prs.ts rules), award cap or not. */
  readonly prs: readonly string[];
  /** Ledger lines this finish added (workout, quest, bonus, PR, side mission, milestone). */
  readonly points: readonly LedgerLine[];
  readonly totalPoints: number;
}

const dayLines = (result: ReplayResult, date: LocalDate): readonly LedgerLine[] =>
  result.days.find((d) => d.date === date)?.ledger ?? [];

const sameLine = (a: LedgerLine, b: LedgerLine): boolean =>
  a.date === b.date && a.source === b.source && a.points === b.points && a.ref === b.ref;

/** Lines in `after` not matched one-for-one by a line in `before`, `after` order kept. */
function addedLines(before: readonly LedgerLine[], after: readonly LedgerLine[]): LedgerLine[] {
  const left = [...before];
  const out: LedgerLine[] = [];
  for (const line of after) {
    const k = left.findIndex((l) => sameLine(l, line));
    if (k >= 0) left.splice(k, 1);
    else out.push(line);
  }
  return out;
}

/**
 * The finish summary of one workout. Points = the ledger lines of its date with the log up to
 * and including it, minus those without it (later events never leak in). PRs = detectPRs
 * against the bests from everything replay processes before it (earlier dates, then earlier
 * the same date; dates before startDate are ignored, like replay). Null for an unknown id.
 */
export function workoutSummary(
  events: readonly DomainEvent[],
  workoutId: string,
  initialState: InitialState,
  tuning: Tuning,
): WorkoutSummary | null {
  const idx = indexOfWorkout(events, workoutId);
  if (idx < 0) return null;
  const workout = events[idx] as WorkoutFinishedEvent;

  let bests: ExerciseBests = {};
  const earlier = events
    .map((e, i) => ({ e, i }))
    .filter(
      (x): x is { e: WorkoutFinishedEvent; i: number } =>
        x.e.type === 'workout_finished' &&
        x.i !== idx &&
        x.e.date >= initialState.startDate &&
        (x.e.date < workout.date || (x.e.date === workout.date && x.i < idx)),
    )
    .sort((a, b) => (a.e.date === b.e.date ? a.i - b.i : a.e.date < b.e.date ? -1 : 1));
  for (const { e } of earlier) bests = detectPRs(bests, e.sets).bests;
  const prs = workout.date >= initialState.startDate ? detectPRs(bests, workout.sets).prs : [];

  const before = dayLines(replay(events.slice(0, idx), initialState, tuning), workout.date);
  const after = dayLines(replay(events.slice(0, idx + 1), initialState, tuning), workout.date);
  const points = addedLines(before, after);

  return {
    workout,
    volumeKg: workoutVolumeKg(workout.sets),
    durationMs: workoutDurationMs(workout),
    prs,
    points,
    totalPoints: points.reduce((acc, l) => acc + l.points, 0),
  };
}

/** Points history: every ledger line, newest first (latest day first, then reverse event order). */
export function pointsHistory(result: ReplayResult): LedgerLine[] {
  const out: LedgerLine[] = [];
  for (let d = result.days.length - 1; d >= 0; d--) {
    const lines = result.days[d].ledger;
    for (let i = lines.length - 1; i >= 0; i--) out.push(lines[i]);
  }
  return out;
}

const dateOf = (e: DomainEvent): LocalDate => (e.type === 'side_mission_assigned' ? e.weekStart : e.date);

/**
 * The app's replay start: the install date, or the earliest event date if earlier (seeded or
 * pre-install data). Side missions are left out: a mid-week install's mission is dated that
 * week's Monday, and replay already handles it. Null when there is neither.
 */
export function appInitialState(
  events: readonly DomainEvent[],
  installDate: LocalDate | null,
  trainingDays: readonly Weekday[],
): InitialState | null {
  let start = installDate;
  for (const e of events) {
    if (e.type === 'side_mission_assigned') continue;
    const d = dateOf(e);
    if (start === null || d < start) start = d;
  }
  return start === null ? null : { trainingDays, startDate: start };
}
