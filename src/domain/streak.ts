// Streak and freezes. Pure. Rule spec: __tests__/scenario.frozen.ts (R8-R11).
// Replay order per day: apply the day's freeze_bought events (ledger checks the balance, then
// addFreeze checks maxHeld), then dayOutcome(questsDone, state.freezes, ...), then stepStreak.

import type { Tuning } from '../config/tuning';
import type { DayOutcome } from './types';

export interface StreakState {
  /** Current run length in counted days (what streak milestones compare against). */
  readonly streak: number;
  /** Freezes held, 0..tuning.freezes.maxHeld. */
  readonly freezes: number;
}

/** Before the first day: streak 0, tuning.freezes.starting freezes (never above maxHeld). */
export function initialStreakState(tuning: Tuning): StreakState {
  return { streak: 0, freezes: Math.min(tuning.freezes.starting, tuning.freezes.maxHeld) };
}

/**
 * One more held freeze (a successful freeze_bought), or null when already at maxHeld (the buy
 * fails and changes nothing). Balance is the ledger's check, not this one.
 */
export function addFreeze(state: StreakState, tuning: Tuning): StreakState | null {
  if (state.freezes >= tuning.freezes.maxHeld) return null;
  return { ...state, freezes: state.freezes + 1 };
}

/**
 * Classify a day. counted: questsDone >= N. Otherwise, the last (open) day is 'open';
 * an earlier day is 'covered' if a freeze is held at the end of it, else 'missed'.
 */
export function dayOutcome(questsDone: number, freezesHeld: number, isOpenDay: boolean, tuning: Tuning): DayOutcome {
  if (questsDone >= tuning.streakMinQuests) return 'counted';
  if (isOpenDay) return 'open';
  return freezesHeld > 0 ? 'covered' : 'missed';
}

/**
 * Apply one day's outcome. counted: streak + 1; covered: one freeze used, streak unchanged;
 * missed: streak 0; open: unchanged. `milestonePoints` is the award when the new streak
 * equals a milestone's days (0 otherwise); only a counted day can reach one.
 */
export function stepStreak(
  state: StreakState,
  outcome: DayOutcome,
  tuning: Tuning,
): { state: StreakState; milestonePoints: number; milestoneDays?: number } {
  switch (outcome) {
    case 'counted': {
      const streak = state.streak + 1;
      const milestone = tuning.streakMilestones.find((m) => m.days === streak);
      const next = { ...state, streak };
      return milestone
        ? { state: next, milestonePoints: milestone.points, milestoneDays: milestone.days }
        : { state: next, milestonePoints: 0 };
    }
    case 'covered':
      if (state.freezes <= 0) throw new Error('covered day with no freeze held');
      return { state: { ...state, freezes: state.freezes - 1 }, milestonePoints: 0 };
    case 'missed':
      return { state: { ...state, streak: 0 }, milestonePoints: 0 };
    case 'open':
      return { state, milestonePoints: 0 };
  }
}
