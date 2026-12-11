import { REST_TIMER_DEFAULT_SECONDS, TUNING } from '@/config/tuning';
import { STORAGE_KEYS } from '@/config/storageKeys';
import { replay } from '@/domain/replay';
import type { DomainEvent, LedgerLine, WorkoutFinishedEvent } from '@/domain/types';
import { lastSessionSets } from '@/domain/workoutHistory';
import { createEventStore, type EventStore } from '@/state/event-store';
import { selectInitialState, selectPointsHistory, selectWorkoutSummary } from '@/state/log-selectors';
import { createWorkoutStore, type WorkoutStore } from '@/state/workout-store';
import type { Repository } from '@/storage/repository';

type MemoryRepo = Repository & { data: Map<string, string> };

function memoryRepo(initial: Record<string, string> = {}): MemoryRepo {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => {
      data.set(k, v);
    },
    removeItem: async (k) => {
      data.delete(k);
    },
  };
}

// 2026-06-01 is a Monday (training day under the default Mon/Wed/Fri schedule).
const MON_18 = new Date(2026, 5, 1, 18, 0, 0);

interface Rig {
  repo: MemoryRepo;
  events: EventStore;
  workout: WorkoutStore;
  setNow: (d: Date) => void;
}

function rig(repo: MemoryRepo = memoryRepo(), installId = 'install-1', start: Date = MON_18): Rig {
  let t = start;
  let n = 0;
  const now = (): Date => t;
  const events = createEventStore({
    repo,
    now,
    getInstallId: async () => installId,
    trainingDays: () => [1, 3, 5],
    tuning: TUNING,
  });
  const workout = createWorkoutStore({ repo, now, makeId: () => `id${++n}`, eventStore: events });
  return { repo, events, workout, setNow: (d) => (t = d) };
}

const savedEvents = (repo: MemoryRepo): DomainEvent[] => JSON.parse(repo.data.get(STORAGE_KEYS.events) ?? '[]');
const workoutsIn = (events: readonly DomainEvent[]): WorkoutFinishedEvent[] =>
  events.filter((e): e is WorkoutFinishedEvent => e.type === 'workout_finished');

/** Fill and complete the first `count` sets of the first exercise with weight x reps. */
function logSets(r: Rig, weightKg: number, reps: number, count = 3): void {
  const w = r.workout.getState();
  const row = w.active!.exercises[0];
  for (const s of row.sets.slice(0, count)) {
    w.editSet(row.id, s.id, { weightKg, reps });
    w.completeSet(row.id, s.id);
  }
}

function ledgerLines(r: Rig): LedgerLine[] {
  const s = r.events.getState();
  const init = selectInitialState(s, [1, 3, 5])!;
  return replay(s.events, init, TUNING).days.flatMap((d) => d.ledger);
}

describe('workout store: starting', () => {
  it('start from a template day: its exercises with empty sets, persisted as in-progress', async () => {
    const r = rig();
    r.workout.getState().startFromTemplate('ppl', 'push');
    const a = r.workout.getState().active!;
    expect(a.name).toBe('Push');
    expect(a.exercises[0].exerciseId).toBe('bench_press');
    expect(a.startedAt).toBe(MON_18.toISOString());
    await r.workout.getState().flush();
    expect(JSON.parse(r.repo.data.get(STORAGE_KEYS.activeWorkout)!)).toEqual(a);
  });

  it('an in-progress workout survives a restart (hydrate)', async () => {
    const r = rig();
    r.workout.getState().startFromTemplate('ppl', 'legs');
    await r.workout.getState().flush();
    const again = rig(r.repo);
    await again.workout.getState().hydrate();
    expect(again.workout.getState().active).toEqual(r.workout.getState().active);
  });

  it('start empty', () => {
    const r = rig();
    r.workout.getState().startEmpty();
    expect(r.workout.getState().active!.exercises).toEqual([]);
    r.workout.getState().addExercise('deadlift');
    expect(r.workout.getState().active!.exercises.map((e) => e.exerciseId)).toEqual(['deadlift']);
  });

  it('repeat last: false with no history; afterwards the last workout exercises and numbers', async () => {
    const r = rig();
    await r.events.getState().load();
    expect(r.workout.getState().repeatLast()).toBe(false);
    expect(r.workout.getState().active).toBeNull();

    r.workout.getState().startFromTemplate('ppl', 'push');
    logSets(r, 60, 8, 2);
    await r.workout.getState().finish();

    expect(r.workout.getState().repeatLast()).toBe(true);
    const a = r.workout.getState().active!;
    expect(a.name).toBe('Push');
    expect(a.exercises.map((e) => e.exerciseId)).toEqual(['bench_press']);
    expect(a.exercises[0].sets.map((s) => [s.weightKg, s.reps, s.completed])).toEqual([
      [60, 8, false],
      [60, 8, false],
    ]);
  });
});

describe('workout store: logging', () => {
  it('complete set marks it done and starts the rest timer from now()', () => {
    const r = rig();
    r.workout.getState().startFromTemplate('ppl', 'push');
    const row = r.workout.getState().active!.exercises[0];
    r.workout.getState().completeSet(row.id, row.sets[0].id);
    expect(r.workout.getState().active!.exercises[0].sets[0].completed).toBe(true);
    expect(r.workout.getState().rest).toEqual({ startedAt: MON_18.toISOString(), seconds: REST_TIMER_DEFAULT_SECONDS });
    r.workout.getState().dismissRest();
    expect(r.workout.getState().rest).toBeNull();
    // Un-completing does not start a timer.
    r.workout.getState().completeSet(row.id, row.sets[0].id, false);
    expect(r.workout.getState().active!.exercises[0].sets[0].completed).toBe(false);
    expect(r.workout.getState().rest).toBeNull();
  });

  it('finish persists exactly one workout event with the completed sets and clears the in-progress one', async () => {
    const r = rig();
    r.workout.getState().startFromTemplate('ppl', 'push');
    logSets(r, 60, 8, 2);
    const e = await r.workout.getState().finish();
    expect(e).not.toBeNull();
    const ws = workoutsIn(savedEvents(r.repo));
    expect(ws).toHaveLength(1);
    expect(ws[0]).toEqual(e);
    expect(ws[0].sets).toEqual([
      { exerciseId: 'bench_press', weightKg: 60, reps: 8 },
      { exerciseId: 'bench_press', weightKg: 60, reps: 8 },
    ]);
    expect(ws[0].date).toBe('2026-06-01');
    expect(r.workout.getState().active).toBeNull();
    expect(r.workout.getState().lastFinishedId).toBe(e!.id);
    await r.workout.getState().flush();
    expect(r.repo.data.has(STORAGE_KEYS.activeWorkout)).toBe(false);
  });

  it('a crash after finish saved the event but before the in-progress copy was removed: no duplicate', async () => {
    const r = rig();
    r.workout.getState().startFromTemplate('ppl', 'push');
    logSets(r, 60, 8, 2);
    await r.workout.getState().flush();
    const inProgress = r.repo.data.get(STORAGE_KEYS.activeWorkout)!;
    const e = (await r.workout.getState().finish())!;
    // The app dies before the async removal lands: the in-progress copy is still stored.
    r.repo.data.set(STORAGE_KEYS.activeWorkout, inProgress);

    const again = rig(r.repo);
    await again.workout.getState().hydrate();
    expect(again.workout.getState().active).toBeNull();
    await again.workout.getState().flush();
    expect(r.repo.data.has(STORAGE_KEYS.activeWorkout)).toBe(false);

    // Even if a finished workout is restored and finished again, the log keeps one event.
    const restarted = rig(r.repo);
    restarted.workout.setState({ active: JSON.parse(inProgress) });
    expect(await restarted.workout.getState().finish()).toEqual(e);
    expect(restarted.workout.getState().active).toBeNull();
    expect(workoutsIn(savedEvents(r.repo)).filter((w) => w.id === e.id)).toHaveLength(1);
    expect(workoutsIn(restarted.events.getState().events)).toHaveLength(1);
  });

  it('appending a workout_finished whose id is already logged adds nothing', async () => {
    const r = rig();
    r.workout.getState().startFromTemplate('ppl', 'push');
    logSets(r, 60, 8, 2);
    const e = (await r.workout.getState().finish())!;
    await r.events.getState().append([{ ...e, finishedAt: new Date(2026, 5, 1, 19).toISOString() }]);
    expect(workoutsIn(savedEvents(r.repo))).toEqual([e]);
    expect(workoutsIn(r.events.getState().events)).toEqual([e]);
  });

  it('finish with no completed set saves nothing and keeps the workout', async () => {
    const r = rig();
    r.workout.getState().startFromTemplate('ppl', 'push');
    expect(await r.workout.getState().finish()).toBeNull();
    expect(workoutsIn(savedEvents(r.repo))).toHaveLength(0);
    expect(r.workout.getState().active).not.toBeNull();
  });
});

describe('points from finishing workouts', () => {
  it('two workouts on the same training day: one 30 workout line and one 10 log_workout quest line', async () => {
    const r = rig();
    r.workout.getState().startFromTemplate('ppl', 'push');
    logSets(r, 60, 8);
    await r.workout.getState().finish();
    r.setNow(new Date(2026, 5, 1, 20, 0));
    r.workout.getState().startFromTemplate('ppl', 'pull');
    logSets(r, 100, 5);
    await r.workout.getState().finish();

    const lines = ledgerLines(r);
    expect(lines.filter((l) => l.source === 'workout')).toEqual([{ date: '2026-06-01', source: 'workout', points: 30 }]);
    expect(lines.filter((l) => l.source === 'quest')).toEqual([
      { date: '2026-06-01', source: 'quest', points: 10, ref: 'log_workout' },
    ]);
  });

  it('first session of an exercise: no PR; a later heavier session: a PR and a 50 line', async () => {
    const r = rig();
    r.workout.getState().startFromTemplate('ppl', 'push');
    logSets(r, 60, 8);
    const first = (await r.workout.getState().finish())!;
    const s1 = selectWorkoutSummary(r.events.getState(), first.id!, [1, 3, 5], TUNING)!;
    expect(s1.prs).toEqual([]);
    expect(s1.points.map((l) => [l.source, l.points])).toEqual([
      ['workout', 30],
      ['quest', 10],
    ]);

    r.setNow(new Date(2026, 5, 3, 18, 0)); // Wednesday
    r.workout.getState().startFromTemplate('ppl', 'push');
    logSets(r, 65, 8);
    const second = (await r.workout.getState().finish())!;
    const s2 = selectWorkoutSummary(r.events.getState(), second.id!, [1, 3, 5], TUNING)!;
    expect(s2.prs).toEqual(['bench_press']);
    expect(s2.points).toContainEqual({ date: '2026-06-03', source: 'pr', points: 50, ref: 'bench_press' });
    expect(ledgerLines(r).filter((l) => l.source === 'pr')).toHaveLength(1);
    // Points history: newest first, the PR line among the Wednesday lines on top.
    const history = selectPointsHistory(r.events.getState(), [1, 3, 5], TUNING);
    expect(history[0].date).toBe('2026-06-03');
    expect(history[history.length - 1].date).toBe('2026-06-01');
  });

  it('last-session lookup returns the previous session numbers', async () => {
    const r = rig();
    r.workout.getState().startFromTemplate('ppl', 'push');
    logSets(r, 60, 8, 2);
    await r.workout.getState().finish();
    r.setNow(new Date(2026, 5, 3, 18, 0));
    r.workout.getState().startFromTemplate('ppl', 'push');
    expect(lastSessionSets(r.events.getState().events, 'bench_press')).toEqual([
      { exerciseId: 'bench_press', weightKg: 60, reps: 8 },
      { exerciseId: 'bench_press', weightKg: 60, reps: 8 },
    ]);
    expect(lastSessionSets(r.events.getState().events, 'overhead_press')).toBeNull();
  });

  it('summary volume and duration', async () => {
    const r = rig();
    r.workout.getState().startFromTemplate('ppl', 'push');
    logSets(r, 60, 8, 2);
    r.setNow(new Date(2026, 5, 1, 18, 45));
    const e = (await r.workout.getState().finish())!;
    const s = selectWorkoutSummary(r.events.getState(), e.id!, [1, 3, 5], TUNING)!;
    expect(s.volumeKg).toBe(2 * 60 * 8);
    expect(s.durationMs).toBe(45 * 60 * 1000);
    expect(s.totalPoints).toBe(40);
  });
});

describe('day open: quest set', () => {
  const questSetsOn = (events: readonly DomainEvent[], date: string) =>
    events.filter((e) => e.type === 'quest_set_saved' && e.date === date);

  it('saved once per day, never recomputed (repeat opens, a restart, even another install id)', async () => {
    const r = rig();
    await r.events.getState().openDay();
    await r.events.getState().openDay();
    const first = questSetsOn(savedEvents(r.repo), '2026-06-01');
    expect(first).toHaveLength(1);

    const restarted = rig(r.repo, 'other-install', new Date(2026, 5, 1, 22, 0));
    await restarted.events.getState().openDay();
    expect(questSetsOn(savedEvents(r.repo), '2026-06-01')).toEqual(first);
    expect(r.repo.data.get(STORAGE_KEYS.installDate)).toBe('2026-06-01');
  });

  it('finish saves the day quest set first when the day was never opened', async () => {
    const r = rig();
    r.workout.getState().startFromTemplate('ppl', 'push');
    logSets(r, 60, 8);
    await r.workout.getState().finish();
    const saved = savedEvents(r.repo);
    const setIdx = saved.findIndex((e) => e.type === 'quest_set_saved');
    const workoutIdx = saved.findIndex((e) => e.type === 'workout_finished');
    expect(setIdx).toBeGreaterThanOrEqual(0);
    expect(setIdx).toBeLessThan(workoutIdx);
  });

  it('local midnight: an open at 23:59:59 and another at 00:00 save two sets for two dates', async () => {
    const r = rig(memoryRepo(), 'install-1', new Date(2026, 4, 31, 23, 59, 59));
    await r.events.getState().openDay();
    r.setNow(new Date(2026, 5, 1, 0, 0, 0));
    await r.events.getState().openDay();
    const saved = savedEvents(r.repo);
    expect(questSetsOn(saved, '2026-05-31')).toHaveLength(1);
    expect(questSetsOn(saved, '2026-06-01')).toHaveLength(1);
  });

  it('concurrent openDay and finish do not lose or duplicate events', async () => {
    const r = rig();
    r.workout.getState().startFromTemplate('ppl', 'push');
    logSets(r, 60, 8);
    await Promise.all([r.events.getState().openDay(), r.workout.getState().finish(), r.events.getState().openDay()]);
    const saved = savedEvents(r.repo);
    expect(questSetsOn(saved, '2026-06-01')).toHaveLength(1);
    expect(workoutsIn(saved)).toHaveLength(1);
    expect(r.events.getState().events).toEqual(saved);
  });
});

describe('protein quick-add (event store)', () => {
  const TARGET = 100;
  const protein = (events: readonly DomainEvent[]) => events.filter((e) => e.type.startsWith('protein_'));

  it('saves the day quest set first, then a protein_added at now(), through the repository', async () => {
    const r = rig();
    await r.events.getState().addProtein(30, TARGET);
    const saved = savedEvents(r.repo);
    expect(saved[0].type).toBe('quest_set_saved');
    expect(protein(saved)).toEqual([{ type: 'protein_added', date: '2026-06-01', grams: 30 }]);
    expect(r.events.getState().events).toEqual(saved);
  });

  it('concurrent taps across the target log exactly one protein_target_reached', async () => {
    const r = rig();
    const s = r.events.getState();
    await Promise.all([s.addProtein(30, TARGET), s.addProtein(30, TARGET), s.addProtein(30, TARGET), s.addProtein(30, TARGET), s.addProtein(30, TARGET)]);
    const saved = savedEvents(r.repo);
    expect(saved.filter((e) => e.type === 'protein_added')).toHaveLength(5);
    expect(saved.filter((e) => e.type === 'protein_target_reached')).toEqual([
      { type: 'protein_target_reached', date: '2026-06-01' },
    ]);
  });

  it('a tap at 23:59 and one at 00:01 land on two local dates', async () => {
    const r = rig(memoryRepo(), 'install-1', new Date(2026, 5, 1, 23, 59));
    await r.events.getState().addProtein(10, TARGET);
    r.setNow(new Date(2026, 5, 2, 0, 1));
    await r.events.getState().addProtein(10, TARGET);
    expect(protein(savedEvents(r.repo))).toEqual([
      { type: 'protein_added', date: '2026-06-01', grams: 10 },
      { type: 'protein_added', date: '2026-06-02', grams: 10 },
    ]);
  });
});
