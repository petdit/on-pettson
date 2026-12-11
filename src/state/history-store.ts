// Hooks for the History screen (M3): domain history views over the app's event store.

import { useMemo } from 'react';

import { DEFAULT_TRAINING_DAYS } from '@/config/tuning';
import { exerciseSeries, loggedExercises, prHistory, workoutsByDate, type PRRecord, type SeriesPoint } from '@/domain/history';
import type { LocalDate, WorkoutFinishedEvent } from '@/domain/types';
import { selectInitialState } from '@/state/log-selectors';
import { useEventStore } from '@/state/log-store';

export function useWorkoutsByDate(): Map<LocalDate, WorkoutFinishedEvent[]> {
  const events = useEventStore((s) => s.events);
  return useMemo(() => workoutsByDate(events), [events]);
}

export function useLoggedExercises(): string[] {
  const events = useEventStore((s) => s.events);
  return useMemo(() => loggedExercises(events), [events]);
}

export function useExerciseSeries(exerciseId: string | null): SeriesPoint[] {
  const events = useEventStore((s) => s.events);
  return useMemo(() => (exerciseId ? exerciseSeries(events, exerciseId) : []), [events, exerciseId]);
}

/** All PRs, newest first. */
export function usePRHistory(): PRRecord[] {
  const events = useEventStore((s) => s.events);
  const installDate = useEventStore((s) => s.installDate);
  return useMemo(() => {
    // Training days do not affect PRs; the start date (replay's) does.
    const init = selectInitialState({ events, installDate }, DEFAULT_TRAINING_DAYS);
    return init ? prHistory(events, init) : [];
  }, [events, installDate]);
}
