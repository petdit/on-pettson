// PR detection (PLAN "PRs" design call; scenario rule R7). Pure.
// Replay per local date: collect that day's workout_finished sets in event order, call
// dayPRs(bestsSoFar, sessions, tuning), write one 'pr' line per `awarded` id, feed
// `detected.length` to the side mission (missionDayFacts prCount), and carry `bests` forward.

import type { Tuning } from '../config/tuning';
import type { WorkoutSet } from './types';

/** Epley estimated 1RM: weight * (1 + reps / 30). No special case for reps = 1. */
export function epley1RM(weightKg: number, reps: number): number {
  return weightKg * (1 + reps / 30);
}

/** Best estimated 1RM per exercise over all earlier sessions. */
export type ExerciseBests = Readonly<Record<string, number>>;

/**
 * Relative float tolerance for "strictly greater": e1RMs that are mathematically equal but
 * computed from different sets (52.5x10 vs 60x5, both 70) must not differ by rounding noise.
 * A numerical-precision guard, not a game number (real lifts differ by far more than this).
 */
const RELATIVE_EPSILON = 1e-9;

const isGreater = (a: number, b: number): boolean => a - b > RELATIVE_EPSILON * Math.max(1, Math.abs(b));

/** A set that can count: finite, weight >= 0, at least 1 rep. Others are ignored entirely. */
const isValidSet = (s: WorkoutSet): boolean =>
  Number.isFinite(s.weightKg) && Number.isFinite(s.reps) && s.weightKg >= 0 && s.reps >= 1;

/**
 * Compare one session with all earlier sessions. Per exercise: the session's best set vs the
 * earlier best; strictly greater = PR. An exercise with no earlier session is a baseline,
 * never a PR. `prs` lists exercise ids in order of first appearance in `sets`; `bests` is the
 * updated record (updated for every exercise, PR or not, award cap or not). Sets with < 1 rep,
 * a negative weight or non-finite numbers are ignored (an exercise with only such sets is not
 * in the session).
 */
export function detectPRs(earlierBests: ExerciseBests, sets: readonly WorkoutSet[]): { prs: string[]; bests: ExerciseBests } {
  const sessionBest = new Map<string, number>(); // insertion order = first appearance
  for (const s of sets) {
    if (!isValidSet(s)) continue;
    const e = epley1RM(s.weightKg, s.reps);
    const prev = sessionBest.get(s.exerciseId);
    if (prev === undefined || e > prev) sessionBest.set(s.exerciseId, e);
  }

  const prs: string[] = [];
  const bests: Record<string, number> = { ...earlierBests };
  for (const [id, best] of sessionBest) {
    const earlier = Object.prototype.hasOwnProperty.call(earlierBests, id) ? earlierBests[id] : undefined;
    if (earlier === undefined) {
      bests[id] = best; // baseline
    } else if (isGreater(best, earlier)) {
      prs.push(id);
      bests[id] = best;
    }
  }
  return { prs, bests };
}

/** The PRs of one day that earn points: the first tuning.prAwardsPerDay, in order. */
export function capPRAwards(dayPRsInOrder: readonly string[], tuning: Tuning): string[] {
  return dayPRsInOrder.slice(0, Math.max(0, tuning.prAwardsPerDay));
}

export interface DayPRResult {
  /** Every PR detected that day, session by session (an exercise can repeat across sessions). */
  readonly detected: string[];
  /** The detected PRs that earn points under the daily cap (a prefix of `detected`). */
  readonly awarded: string[];
  /** Bests after the day's sessions. */
  readonly bests: ExerciseBests;
}

/**
 * All of one local day's sessions, in event order. Each session compares with everything
 * before it, including earlier sessions the same day.
 */
export function dayPRs(earlierBests: ExerciseBests, sessions: readonly (readonly WorkoutSet[])[], tuning: Tuning): DayPRResult {
  let bests = earlierBests;
  const detected: string[] = [];
  for (const sets of sessions) {
    const r = detectPRs(bests, sets);
    detected.push(...r.prs);
    bests = r.bests;
  }
  return { detected, awarded: capPRAwards(detected, tuning), bests };
}
