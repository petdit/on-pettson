// The Today screen's hook and quest tap action (M4), over the app's event store (log-store.ts).

import { useMemo } from 'react';

import { DEFAULT_TRAINING_DAYS, TUNING } from '@/config/tuning';
import type { TodayState } from '@/domain/today';
import { useToday } from '@/hooks/use-today';
import { useEventStore } from '@/state/log-store';
import { selectTodayState } from '@/state/today-selectors';

/**
 * Today's state: balance, streak + next milestone, freezes, today's quests (done / auto), the
 * all-done bonus, the week's side mission and the companion. Re-derives when the log changes
 * or the local date rolls over. `loaded` is false until the event log is read.
 */
export function useTodayState(): TodayState & { readonly loaded: boolean } {
  const events = useEventStore((s) => s.events);
  const installDate = useEventStore((s) => s.installDate);
  const loaded = useEventStore((s) => s.loaded);
  const today = useToday();
  return useMemo(
    () => ({ ...selectTodayState({ events, installDate }, today, DEFAULT_TRAINING_DAYS, TUNING), loaded }),
    [events, installDate, today, loaded],
  );
}

/**
 * Tap an honor-system quest at now(). Resolves true when the completion was saved; false for
 * an auto quest (log_workout, hit_protein, downloaded_app), one not in today's set, or one
 * already done.
 */
export function completeQuest(questId: string): Promise<boolean> {
  return useEventStore.getState().completeQuest(questId);
}
