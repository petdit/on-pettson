// History view data (M3): month calendar grid, workouts by local date, per-exercise series and
// the PR list. Pure; the "current month" comes in as a Date from the caller's clock.
// Days are the workout event's `date`: the local date of the finish, as the Log writes it.

import { addDays, parseLocalDate, weekdayOf } from './days';
import { detectPRs, epley1RM, type ExerciseBests } from './prs';
import type { DomainEvent, InitialState, LocalDate, WorkoutFinishedEvent, WorkoutSet } from './types';

/** A calendar month; `month` is 1..12. */
export interface MonthRef {
  readonly year: number;
  readonly month: number;
}

/** The local month containing `date`. */
export function monthOf(date: Date): MonthRef {
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
}

/** The month `delta` months after `m` (negative: before). */
export function shiftMonth(m: MonthRef, delta: number): MonthRef {
  const index = m.year * 12 + (m.month - 1) + delta;
  return { year: Math.floor(index / 12), month: (((index % 12) + 12) % 12) + 1 };
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

/**
 * The month as Monday-first weeks of 7 cells: a local date, or null for days outside the month.
 * Weeks run Monday to Sunday, like side-mission weeks.
 */
export function monthGrid(m: MonthRef): (LocalDate | null)[][] {
  const first = `${m.year}-${pad2(m.month)}-01`;
  parseLocalDate(first);
  const lead = (weekdayOf(first) + 6) % 7; // Monday = 0
  const cells: (LocalDate | null)[] = Array.from({ length: lead }, () => null);
  for (let d = first; parseLocalDate(d).getMonth() + 1 === m.month; d = addDays(d, 1)) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (LocalDate | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

const isWorkout = (e: DomainEvent): e is WorkoutFinishedEvent => e.type === 'workout_finished';

/** Finished workouts grouped by local date, dates ascending, log order within a day. */
export function workoutsByDate(events: readonly DomainEvent[]): Map<LocalDate, WorkoutFinishedEvent[]> {
  const byDate = new Map<LocalDate, WorkoutFinishedEvent[]>();
  for (const e of events) {
    if (!isWorkout(e)) continue;
    const list = byDate.get(e.date);
    if (list) list.push(e);
    else byDate.set(e.date, [e]);
  }
  return new Map([...byDate.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** Exercise ids that appear in any finished workout, in order of first appearance. */
export function loggedExercises(events: readonly DomainEvent[]): string[] {
  const seen = new Set<string>();
  for (const e of events) if (isWorkout(e)) for (const s of e.sets) seen.add(s.exerciseId);
  return [...seen];
}

interface Session {
  readonly workout: WorkoutFinishedEvent;
  readonly id: string;
}

/** Finished workouts by date, then log order (the order replay and PR detection use). */
function sessionsInOrder(events: readonly DomainEvent[]): Session[] {
  return events
    .map((e, i) => ({ e, i }))
    .filter((x): x is { e: WorkoutFinishedEvent; i: number } => isWorkout(x.e))
    .sort((a, b) => (a.e.date === b.e.date ? a.i - b.i : a.e.date < b.e.date ? -1 : 1))
    .map(({ e, i }) => ({ workout: e, id: e.id ?? `#${i}` }));
}

export interface SeriesPoint {
  readonly date: LocalDate;
  readonly workoutId: string;
  /** The session's best estimated 1RM (Epley) for the exercise, in kg. */
  readonly bestE1RMKg: number;
}

/**
 * One point per session that has the exercise: its best Epley e1RM, oldest first. Uses the PR
 * rules' set filter (detectPRs from an empty record), so sets PRs ignore are ignored here too.
 */
export function exerciseSeries(events: readonly DomainEvent[], exerciseId: string): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  for (const { workout, id } of sessionsInOrder(events)) {
    const best = sessionBest(workout.sets, exerciseId);
    if (best !== undefined) out.push({ date: workout.date, workoutId: id, bestE1RMKg: best });
  }
  return out;
}

const sessionBest = (sets: readonly WorkoutSet[], exerciseId: string): number | undefined => {
  const bests: ExerciseBests = detectPRs({}, sets).bests;
  return Object.prototype.hasOwnProperty.call(bests, exerciseId) ? bests[exerciseId] : undefined;
};

export interface PRRecord {
  readonly date: LocalDate;
  readonly workoutId: string;
  readonly exerciseId: string;
  /** The session's best set of the exercise (the one that set the PR). */
  readonly set: WorkoutSet;
  readonly e1RMKg: number;
}

/**
 * The set whose e1RM is the session best detectPRs recorded (same epley1RM call, so equal
 * exactly; detectPRs keeps the first set on a tie, and so does find).
 */
function bestSetOf(sets: readonly WorkoutSet[], exerciseId: string, e1RMKg: number): WorkoutSet {
  const s = sets.find((x) => x.exerciseId === exerciseId && epley1RM(x.weightKg, x.reps) === e1RMKg);
  if (!s) throw new Error(`no set of ${exerciseId} with e1RM ${e1RMKg}`);
  return s;
}

/**
 * Every PR (prs.ts rules: first session a baseline, session best vs all earlier sessions),
 * newest first. Workouts before initialState.startDate are ignored, like replay. Award cap or
 * not: this lists PRs, not points.
 */
export function prHistory(events: readonly DomainEvent[], initialState: InitialState): PRRecord[] {
  let bests: ExerciseBests = {};
  const out: PRRecord[] = [];
  for (const { workout, id } of sessionsInOrder(events)) {
    if (workout.date < initialState.startDate) continue;
    const r = detectPRs(bests, workout.sets);
    for (const exerciseId of r.prs) {
      const e1RMKg = r.bests[exerciseId];
      out.push({ date: workout.date, workoutId: id, exerciseId, set: bestSetOf(workout.sets, exerciseId, e1RMKg), e1RMKg });
    }
    bests = r.bests;
  }
  return out.reverse();
}
