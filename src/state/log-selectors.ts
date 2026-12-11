// Derived data for the Log and Profile screens, computed from the event store's state.
// Pure functions of the state: React hooks over them live in src/state/log-store.ts.

import type { Tuning, Weekday } from '@/config/tuning';
import { replay } from '@/domain/replay';
import type { InitialState, LedgerLine, ReplayResult } from '@/domain/types';
import { appInitialState, pointsHistory, workoutSummary, type WorkoutSummary } from '@/domain/workoutHistory';
import type { EventStoreState } from '@/state/event-store';

type EventsView = Pick<EventStoreState, 'events' | 'installDate'>;

export function selectInitialState(s: EventsView, trainingDays: readonly Weekday[]): InitialState | null {
  return appInitialState(s.events, s.installDate, trainingDays);
}

export function selectReplay(s: EventsView, trainingDays: readonly Weekday[], tuning: Tuning): ReplayResult {
  const init = selectInitialState(s, trainingDays);
  return init ? replay(s.events, init, tuning) : { days: [] };
}

/** Points history rows (date, source, points, ref), newest first. */
export function selectPointsHistory(s: EventsView, trainingDays: readonly Weekday[], tuning: Tuning): LedgerLine[] {
  return pointsHistory(selectReplay(s, trainingDays, tuning));
}

export function selectWorkoutSummary(
  s: EventsView,
  workoutId: string,
  trainingDays: readonly Weekday[],
  tuning: Tuning,
): WorkoutSummary | null {
  const init = selectInitialState(s, trainingDays);
  return init ? workoutSummary(s.events, workoutId, init, tuning) : null;
}
