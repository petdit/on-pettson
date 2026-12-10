// PR detection (PLAN "PRs" design call). Pure.

import type { WorkoutSet } from './types';

/** Epley estimated 1RM: weight * (1 + reps / 30). No special case for reps = 1. */
export function epley1RM(weightKg: number, reps: number): number {
  throw new Error('not implemented');
}

/** Best estimated 1RM per exercise over all earlier sessions. */
export type ExerciseBests = Readonly<Record<string, number>>;

/**
 * Compare one session with all earlier sessions. Per exercise: the session's best set vs the
 * earlier best; strictly greater = PR. An exercise with no earlier session is a baseline,
 * never a PR. `prs` lists exercise ids in order of first appearance in `sets`; `bests` is the
 * updated record (updated for every exercise, PR or not, award cap or not).
 */
export function detectPRs(earlierBests: ExerciseBests, sets: readonly WorkoutSet[]): { prs: string[]; bests: ExerciseBests } {
  throw new Error('not implemented');
}
