// Derived data for the Today screen (M4), computed from the event store's state. Pure: the
// React hook over it lives in src/state/today-store.ts.

import type { Tuning, Weekday } from '@/config/tuning';
import { todayState, type TodayState } from '@/domain/today';
import type { LocalDate } from '@/domain/types';
import type { EventStoreState } from '@/state/event-store';
import { selectInitialState } from '@/state/log-selectors';

type EventsView = Pick<EventStoreState, 'events' | 'installDate'>;

/** Today's state on local date `today` (balance = the Points history sum). */
export function selectTodayState(
  s: EventsView,
  today: LocalDate,
  trainingDays: readonly Weekday[],
  tuning: Tuning,
): TodayState {
  return todayState(s.events, selectInitialState(s, trainingDays), today, tuning);
}
