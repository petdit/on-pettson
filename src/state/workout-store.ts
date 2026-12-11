import { create, type StoreApi, type UseBoundStore } from 'zustand';

import { STORAGE_KEYS } from '@/config/storageKeys';
import { REST_TIMER_DEFAULT_SECONDS } from '@/config/tuning';
import { TEMPLATES, type Template } from '@/data/templates';
import {
  addExercise,
  addSet,
  buildWorkoutEvent,
  editSet,
  removeExercise,
  removeSet,
  setCompleted,
  startEmpty,
  startFromTemplate,
  startRepeatLast,
  type ActiveWorkout,
  type MakeId,
  type SetPatch,
} from '@/domain/activeWorkout';
import type { WorkoutFinishedEvent } from '@/domain/types';
import type { EventStoreState } from '@/state/event-store';
import type { Repository } from '@/storage/repository';

export interface WorkoutStoreDeps {
  readonly repo: Repository;
  /** The app clock (src/platform/clock.ts `now` in the app). */
  readonly now: () => Date;
  readonly makeId: MakeId;
  readonly eventStore: Pick<StoreApi<EventStoreState>, 'getState'>;
  readonly restSeconds?: number;
  /** Templates startFromTemplate can start: built-ins plus user templates (default: built-ins). */
  readonly templates?: () => readonly Template[];
}

/** Rest countdown: ends at startedAt + seconds. */
export interface RestTimer {
  /** ISO instant. */
  readonly startedAt: string;
  readonly seconds: number;
}

export interface WorkoutStoreState {
  /** The in-progress workout, or null. Saved to storage on every change. */
  readonly active: ActiveWorkout | null;
  /** True once a saved in-progress workout has been read back (hydrate). */
  readonly hydrated: boolean;
  readonly rest: RestTimer | null;
  /** Id of the workout finished last in this session (for the summary screen). */
  readonly lastFinishedId: string | null;

  /** Restore a saved in-progress workout (app start). Keeps one already started. */
  hydrate(): Promise<void>;
  /** The start actions replace any in-progress workout (the UI confirms first). */
  startFromTemplate(templateId: string, dayId: string): void;
  startEmpty(name?: string): void;
  /** Repeat the last finished workout. False (nothing changes) when none; needs the event log loaded. */
  repeatLast(): boolean;
  addExercise(exerciseId: string): void;
  removeExercise(rowId: string): void;
  addSet(rowId: string): void;
  removeSet(rowId: string, setId: string): void;
  editSet(rowId: string, setId: string, patch: SetPatch): void;
  /** Mark a set done (or not, with `false`). Marking it done starts the rest timer. */
  completeSet(rowId: string, setId: string, completed?: boolean): void;
  dismissRest(): void;
  /** Throw away the in-progress workout. */
  discard(): void;
  /**
   * Save the workout as a workout_finished event (after the day open, so today's quest set is
   * saved first) and clear it. Null, and nothing saved, when no set is completed with >= 1 rep.
   */
  finish(): Promise<WorkoutFinishedEvent | null>;
  /** Resolves once pending in-progress writes are stored. */
  flush(): Promise<void>;
}

export type WorkoutStore = UseBoundStore<StoreApi<WorkoutStoreState>>;

export function createWorkoutStore(deps: WorkoutStoreDeps): WorkoutStore {
  const restSeconds = deps.restSeconds ?? REST_TIMER_DEFAULT_SECONDS;
  let writes: Promise<void> = Promise.resolve();
  let finishing: Promise<WorkoutFinishedEvent | null> | null = null;

  /** The logged workout_finished event with this id, if any (loads the event log). */
  const loggedFinish = async (id: string): Promise<WorkoutFinishedEvent | undefined> => {
    const events = deps.eventStore.getState();
    await events.load();
    return deps.eventStore
      .getState()
      .events.find((e): e is WorkoutFinishedEvent => e.type === 'workout_finished' && e.id === id);
  };

  const store = create<WorkoutStoreState>()((set, get) => {
    const edit = (f: (w: ActiveWorkout) => ActiveWorkout): void => {
      const w = get().active;
      if (w) set({ active: f(w) });
    };
    const begin = (w: ActiveWorkout): void => set({ active: w, rest: null });

    return {
      active: null,
      hydrated: false,
      rest: null,
      lastFinishedId: null,

      hydrate: async () => {
        const raw = await deps.repo.getItem(STORAGE_KEYS.activeWorkout);
        if (raw !== null && get().active === null) {
          const saved = JSON.parse(raw) as ActiveWorkout;
          const finished = await loggedFinish(saved.id);
          // A workout started meanwhile wins (its own writes replace the saved copy).
          if (get().active === null) {
            if (!finished) set({ active: saved });
            else {
              // Already finished (the app died before the saved copy was removed): drop it,
              // queued with the in-progress writes so a later start's write lands after.
              writes = writes.then(() => deps.repo.removeItem(STORAGE_KEYS.activeWorkout));
              await writes;
            }
          }
        }
        set({ hydrated: true });
      },
      startFromTemplate: (templateId, dayId) =>
        begin(startFromTemplate(templateId, dayId, deps.now(), deps.makeId, deps.templates?.() ?? TEMPLATES)),
      startEmpty: (name) => begin(startEmpty(deps.now(), deps.makeId, name)),
      repeatLast: () => {
        const w = startRepeatLast(deps.eventStore.getState().events, deps.now(), deps.makeId);
        if (!w) return false;
        begin(w);
        return true;
      },
      addExercise: (exerciseId) => edit((w) => addExercise(w, exerciseId, deps.makeId)),
      removeExercise: (rowId) => edit((w) => removeExercise(w, rowId)),
      addSet: (rowId) => edit((w) => addSet(w, rowId, deps.makeId)),
      removeSet: (rowId, setId) => edit((w) => removeSet(w, rowId, setId)),
      editSet: (rowId, setId, patch) => edit((w) => editSet(w, rowId, setId, patch)),
      completeSet: (rowId, setId, completed = true) => {
        const before = get().active;
        edit((w) => setCompleted(w, rowId, setId, completed));
        if (completed && get().active !== before) {
          set({ rest: { startedAt: deps.now().toISOString(), seconds: restSeconds } });
        }
      },
      dismissRest: () => set({ rest: null }),
      discard: () => set({ active: null, rest: null }),
      finish: () => {
        finishing ??= (async () => {
          const w = get().active;
          if (!w) return null;
          const at = deps.now();
          const event = buildWorkoutEvent(w, at);
          if (event.sets.length === 0) return null;
          const events = deps.eventStore.getState();
          await events.openDay(at);
          await events.append([event]); // a no-op if this workout id is already logged
          if (get().active?.id === w.id) set({ active: null, rest: null });
          set({ lastFinishedId: w.id });
          return (await loggedFinish(w.id)) ?? event;
        })().finally(() => {
          finishing = null;
        });
        return finishing;
      },
      flush: () => writes,
    };
  });

  // Persist the in-progress workout on every change, one write at a time, in order.
  store.subscribe((s, prev) => {
    if (s.active === prev.active) return;
    const active = s.active;
    writes = writes
      .then(() =>
        active
          ? deps.repo.setItem(STORAGE_KEYS.activeWorkout, JSON.stringify(active))
          : deps.repo.removeItem(STORAGE_KEYS.activeWorkout),
      )
      .catch((err: unknown) => console.error('saving the in-progress workout failed', err));
  });

  return store;
}
