// Streak and freezes. Pure.

import type { Tuning } from '../config/tuning';
import type { DayOutcome } from './types';

export interface StreakState {
  readonly streak: number;
  readonly freezes: number;
}

/**
 * Classify a day. counted: questsDone >= N. Otherwise, the last (open) day is 'open';
 * an earlier day is 'covered' if a freeze is held at the end of it, else 'missed'.
 */
export function dayOutcome(questsDone: number, freezesHeld: number, isOpenDay: boolean, tuning: Tuning): DayOutcome {
  throw new Error('not implemented');
}

/**
 * Apply one day's outcome. counted: streak + 1; covered: one freeze used, streak unchanged;
 * missed: streak 0; open: unchanged. `milestonePoints` is the award when the new streak
 * equals a milestone's days (0 otherwise).
 */
export function stepStreak(
  state: StreakState,
  outcome: DayOutcome,
  tuning: Tuning,
): { state: StreakState; milestonePoints: number; milestoneDays?: number } {
  throw new Error('not implemented');
}
