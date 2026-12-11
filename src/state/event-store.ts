import { create, type StoreApi, type UseBoundStore } from 'zustand';

import type { Tuning, Weekday } from '@/config/tuning';
import { localDateKey } from '@/domain/dates';
import { dayOpenEvents } from '@/domain/dayOpen';
import { proteinAddEvents } from '@/domain/protein';
import { questTapEvents } from '@/domain/today';
import type { DomainEvent, LocalDate } from '@/domain/types';
import { ensureInstallDate, loadEvents, loadInstallDate, saveEvents } from '@/storage/event-log';
import type { Repository } from '@/storage/repository';

export interface EventStoreDeps {
  readonly repo: Repository;
  /** The app clock (src/platform/clock.ts `now` in the app). */
  readonly now: () => Date;
  readonly getInstallId: () => Promise<string>;
  readonly trainingDays: () => readonly Weekday[];
  readonly tuning: Tuning;
}

export interface EventStoreState {
  /** The event log, mirrored from storage (storage is the source of truth). [] until loaded. */
  readonly events: readonly DomainEvent[];
  readonly installDate: LocalDate | null;
  readonly loaded: boolean;
  /** Read the log from storage (once; later calls wait for the same read). */
  load(): Promise<void>;
  /**
   * Day open: save the install date (first ever open), today's quest set and the week's side
   * mission if not saved yet. Never redraws a saved one. `at` defaults to now().
   */
  openDay(at?: Date): Promise<void>;
  /**
   * Append events to the log and storage. A workout_finished whose id is already logged is
   * dropped, so finishing the same workout twice (e.g. restored after a crash) logs it once.
   */
  append(events: readonly DomainEvent[]): Promise<void>;
  /**
   * Protein quick-add at `at` (default now()): runs the day open first (so the day's quest set
   * is saved), then appends what the domain returns (protein_added, plus that day's
   * protein_target_reached when this add reaches `targetG`). Computed inside the write queue,
   * so concurrent taps never log the target twice.
   */
  addProtein(grams: number, targetG: number, at?: Date): Promise<void>;
  /**
   * Honor-system tap on `questId` at `at` (default now()): runs the day open first, then saves
   * a quest_completed (via 'tap') for that local day. Resolves true when saved; false (nothing
   * saved) for an auto quest, a quest not in the day's set, or one already done. Decided
   * inside the write queue, so a double tap saves once.
   */
  completeQuest(questId: string, at?: Date): Promise<boolean>;
}

export type EventStore = UseBoundStore<StoreApi<EventStoreState>>;

/** [id] of a workout_finished event that has one, else []. */
const finishedId = (e: DomainEvent): string[] => (e.type === 'workout_finished' && e.id !== undefined ? [e.id] : []);

/**
 * The event log store. All writes run one at a time on top of a completed load, so concurrent
 * calls (day open racing a workout finish) neither lose nor duplicate events.
 */
export function createEventStore(deps: EventStoreDeps): EventStore {
  let loading: Promise<void> | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = queue.then(fn);
    queue = run.catch(() => undefined);
    return run;
  };

  return create<EventStoreState>()((set, get) => {
    const ensureLoaded = (): Promise<void> => {
      loading ??= (async () => {
        const [events, installDate] = await Promise.all([loadEvents(deps.repo), loadInstallDate(deps.repo)]);
        set({ events, installDate, loaded: true });
      })().catch((err: unknown) => {
        loading = null; // allow a retry
        throw err;
      });
      return loading;
    };

    /** Storage first, then memory: the mirror never shows an event storage does not have. */
    const write = async (events: readonly DomainEvent[]): Promise<void> => {
      await saveEvents(deps.repo, events);
      set({ events });
    };

    return {
      events: [],
      installDate: null,
      loaded: false,
      load: ensureLoaded,
      openDay: (at) =>
        serial(async () => {
          await ensureLoaded();
          const time = at ?? deps.now();
          let installDate = get().installDate;
          if (installDate === null) {
            installDate = await ensureInstallDate(deps.repo, localDateKey(time));
            set({ installDate });
          }
          const installId = await deps.getInstallId();
          const add = dayOpenEvents(get().events, installId, installDate, time, deps.trainingDays(), deps.tuning);
          if (add.length > 0) await write([...get().events, ...add]);
        }),
      append: (events) =>
        serial(async () => {
          await ensureLoaded();
          const logged = new Set(get().events.flatMap(finishedId));
          const add = events.filter((e) => {
            const id = finishedId(e)[0];
            if (id === undefined) return true;
            if (logged.has(id)) return false;
            logged.add(id);
            return true;
          });
          if (add.length > 0) await write([...get().events, ...add]);
        }),
      addProtein: async (grams, targetG, at) => {
        const time = at ?? deps.now();
        await get().openDay(time);
        await serial(async () => {
          await write([...get().events, ...proteinAddEvents(get().events, grams, time, targetG)]);
        });
      },
      completeQuest: async (questId, at) => {
        const time = at ?? deps.now();
        await get().openDay(time);
        return serial(async () => {
          const add = questTapEvents(get().events, questId, time);
          if (add.length === 0) return false;
          await write([...get().events, ...add]);
          return true;
        });
      },
    };
  });
}
