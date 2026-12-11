// The app's Log stores (AsyncStorage repository, app clock) and the hooks the UI uses.
// Tests build their own stores with createEventStore / createWorkoutStore.

import { useEffect, useMemo } from 'react';

import { DEFAULT_TRAINING_DAYS, RECENT_WORKOUTS_LIMIT, TUNING } from '@/config/tuning';
import { TEMPLATES } from '@/data/templates';
import type { LedgerLine, WorkoutSet } from '@/domain/types';
import { lastSessionSets, recentWorkouts, type RecentWorkout, type WorkoutSummary } from '@/domain/workoutHistory';
import { useToday } from '@/hooks/use-today';
import { now } from '@/platform/clock';
import { useTemplateStore } from '@/state/app-templates';
import { createEventStore } from '@/state/event-store';
import { startInstallId } from '@/state/install-id-store';
import { selectPointsHistory, selectReplay, selectWorkoutSummary } from '@/state/log-selectors';
import { createWorkoutStore } from '@/state/workout-store';
import { repository } from '@/storage/async-storage-repository';
import { generateInstallId } from '@/storage/install-id';

/** Training schedule until onboarding/settings exist (M6). */
const trainingDays = () => DEFAULT_TRAINING_DAYS;

export const useEventStore = createEventStore({
  repo: repository,
  now,
  getInstallId: () => startInstallId(repository),
  trainingDays,
  tuning: TUNING,
});

export const useWorkoutStore = createWorkoutStore({
  repo: repository,
  now,
  makeId: () => generateInstallId(),
  eventStore: useEventStore,
  templates: () => [...TEMPLATES, ...useTemplateStore.getState().templates],
});

/**
 * Call once at the app root: loads the event log and the in-progress workout, and runs the
 * day open (saves today's quest set + the week's mission) on mount and again when the local
 * date rolls over.
 */
export function useDayOpener(): void {
  const today = useToday();
  useEffect(() => {
    useWorkoutStore
      .getState()
      .hydrate()
      .catch((err) => console.error('loading the in-progress workout failed', err));
  }, []);
  useEffect(() => {
    useEventStore
      .getState()
      .openDay()
      .catch((err) => console.error('day open failed', err));
  }, [today]);
}

/** Points history rows, newest first. */
export function usePointsHistory(): LedgerLine[] {
  const events = useEventStore((s) => s.events);
  const installDate = useEventStore((s) => s.installDate);
  return useMemo(() => selectPointsHistory({ events, installDate }, trainingDays(), TUNING), [events, installDate]);
}

/** The companion's current swole level, domain scale 0..4 (latest replayed day; 0 before any). */
export function useSwoleLevel(): number {
  const events = useEventStore((s) => s.events);
  const installDate = useEventStore((s) => s.installDate);
  return useMemo(() => {
    const days = selectReplay({ events, installDate }, trainingDays(), TUNING).days;
    return days.length > 0 ? days[days.length - 1].swoleLevel : 0;
  }, [events, installDate]);
}

export function useRecentWorkouts(limit: number = RECENT_WORKOUTS_LIMIT): RecentWorkout[] {
  const events = useEventStore((s) => s.events);
  return useMemo(() => recentWorkouts(events, limit), [events, limit]);
}

/** The previous session's sets of an exercise (null if never logged). */
export function useLastSessionSets(exerciseId: string, beforeWorkoutId?: string): WorkoutSet[] | null {
  const events = useEventStore((s) => s.events);
  return useMemo(() => lastSessionSets(events, exerciseId, beforeWorkoutId), [events, exerciseId, beforeWorkoutId]);
}

export function useWorkoutSummary(workoutId: string | null): WorkoutSummary | null {
  const events = useEventStore((s) => s.events);
  const installDate = useEventStore((s) => s.installDate);
  return useMemo(
    () => (workoutId ? selectWorkoutSummary({ events, installDate }, workoutId, trainingDays(), TUNING) : null),
    [events, installDate, workoutId],
  );
}
