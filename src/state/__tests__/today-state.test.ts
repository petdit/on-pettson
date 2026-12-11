import { TUNING } from '@/config/tuning';
import { STORAGE_KEYS } from '@/config/storageKeys';
import { QUEST_DOWNLOADED_APP, QUEST_LOG_WORKOUT } from '@/data/quests';
import { isTappableQuest } from '@/domain/today';
import type { DomainEvent, QuestSetSavedEvent } from '@/domain/types';
import { createEventStore, type EventStore } from '@/state/event-store';
import { selectPointsHistory } from '@/state/log-selectors';
import { selectTodayState } from '@/state/today-selectors';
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

const DAYS = [1, 3, 5] as const;
// 2026-06-03 is a Wednesday (training day under Mon/Wed/Fri); installed the week before.
const WED_18 = new Date(2026, 5, 3, 18, 0, 0);
const INSTALL = '2026-05-25';

function rig(start: Date = WED_18, repo: MemoryRepo = memoryRepo({ [STORAGE_KEYS.installDate]: INSTALL })) {
  let t = start;
  const store: EventStore = createEventStore({
    repo,
    now: () => t,
    getInstallId: async () => 'install-1',
    trainingDays: () => DAYS,
    tuning: TUNING,
  });
  return { repo, store, setNow: (d: Date) => (t = d) };
}

const saved = (repo: MemoryRepo): DomainEvent[] => JSON.parse(repo.data.get(STORAGE_KEYS.events) ?? '[]');
const setOf = (events: readonly DomainEvent[], date: string): string[] =>
  (events.find((e): e is QuestSetSavedEvent => e.type === 'quest_set_saved' && e.date === date)?.questIds ?? []).slice();
const taps = (events: readonly DomainEvent[]) => events.filter((e) => e.type === 'quest_completed');

describe('event store: completeQuest', () => {
  it("runs the day open, then saves a tap for an honor quest in today's set", async () => {
    const r = rig();
    await r.store.getState().openDay();
    const honor = setOf(r.store.getState().events, '2026-06-03').find(isTappableQuest)!;
    expect(await r.store.getState().completeQuest(honor)).toBe(true);
    expect(taps(saved(r.repo))).toEqual([{ type: 'quest_completed', date: '2026-06-03', questId: honor, via: 'tap' }]);
  });

  it('opens the day itself when no set is saved yet', async () => {
    const r = rig();
    // The set is drawn on the tap's own day open; find a tappable id by opening a twin store.
    const twin = rig();
    await twin.store.getState().openDay();
    const honor = setOf(twin.store.getState().events, '2026-06-03').find(isTappableQuest)!;
    expect(await r.store.getState().completeQuest(honor)).toBe(true);
    expect(setOf(saved(r.repo), '2026-06-03')).toContain(honor);
    expect(taps(saved(r.repo))).toHaveLength(1);
  });

  it('refuses (false, nothing saved) an auto quest or a quest not in the set', async () => {
    const r = rig();
    await r.store.getState().openDay();
    expect(setOf(r.store.getState().events, '2026-06-03')).toContain(QUEST_LOG_WORKOUT);
    expect(await r.store.getState().completeQuest(QUEST_LOG_WORKOUT)).toBe(false);
    expect(await r.store.getState().completeQuest(QUEST_DOWNLOADED_APP)).toBe(false);
    expect(await r.store.getState().completeQuest('not_a_quest')).toBe(false);
    expect(taps(saved(r.repo))).toEqual([]);
  });

  it('a double tap (concurrent) saves the completion once', async () => {
    const r = rig();
    await r.store.getState().openDay();
    const honor = setOf(r.store.getState().events, '2026-06-03').find(isTappableQuest)!;
    const results = await Promise.all([r.store.getState().completeQuest(honor), r.store.getState().completeQuest(honor)]);
    expect(results.sort()).toEqual([false, true]);
    expect(taps(saved(r.repo))).toHaveLength(1);
  });

  it('local midnight: a tap at 23:59:59.999 lands on that day; at 00:00 on the new day', async () => {
    const r = rig(new Date(2026, 5, 3, 23, 59, 59, 999));
    await r.store.getState().openDay();
    const honor = setOf(r.store.getState().events, '2026-06-03').find(isTappableQuest)!;
    expect(await r.store.getState().completeQuest(honor)).toBe(true);
    expect(taps(saved(r.repo)).map((e) => e.date)).toEqual(['2026-06-03']);

    const thu = new Date(2026, 5, 4, 0, 0, 0, 0);
    r.setNow(thu);
    // The tap runs Thursday's day open, then judges the quest against Thursday's set.
    const result = await r.store.getState().completeQuest(honor);
    const thuSet = setOf(r.store.getState().events, '2026-06-04');
    expect(thuSet.length).toBeGreaterThan(0);
    expect(result).toBe(thuSet.includes(honor));
    expect(taps(saved(r.repo)).map((e) => e.date)).toEqual(thuSet.includes(honor) ? ['2026-06-03', '2026-06-04'] : ['2026-06-03']);
  });
});

describe('selectTodayState', () => {
  it('complete every quest -> +25 bonus line; balance equals the Points history sum', async () => {
    const r = rig();
    await r.store.getState().openDay();
    const set = setOf(r.store.getState().events, '2026-06-03');
    await r.store.getState().append([
      { type: 'workout_finished', date: '2026-06-03', id: 'w1', sets: [{ exerciseId: 'bench_press', weightKg: 60, reps: 5 }] },
    ]);
    for (const id of set.filter(isTappableQuest)) await r.store.getState().completeQuest(id);

    const state = r.store.getState();
    const today = selectTodayState(state, '2026-06-03', DAYS, TUNING);
    expect(today.quests.map((q) => q.id)).toEqual(set);
    expect(today.quests.every((q) => q.done)).toBe(true);
    expect(today.allDone).toBe(true);
    expect(today.allDoneBonus.paid).toBe(true);

    const history = selectPointsHistory(state, DAYS, TUNING);
    expect(history.filter((l) => l.source === 'all_quests_bonus')).toEqual([
      { date: '2026-06-03', source: 'all_quests_bonus', points: 25 },
    ]);
    expect(today.balance).toBe(history.reduce((acc, l) => acc + l.points, 0));
    expect(today.balance).toBe(TUNING.points.workout + set.length * TUNING.points.quest + 25);
  });

  it('nothing loaded yet: an empty state, no throw', () => {
    const s = selectTodayState({ events: [], installDate: null }, '2026-06-03', DAYS, TUNING);
    expect(s.balance).toBe(0);
    expect(s.quests).toEqual([]);
  });

  it('days missed since the last open count before the day open saves anything (streak 0)', () => {
    const events: DomainEvent[] = [];
    for (const date of ['2026-05-25', '2026-05-26', '2026-05-27']) {
      events.push({ type: 'quest_set_saved', date, questIds: ['water_2l', 'make_bed', 'gym_meme'] });
      for (const questId of ['water_2l', 'make_bed', 'gym_meme']) events.push({ type: 'quest_completed', date, questId, via: 'tap' });
    }
    expect(selectTodayState({ events, installDate: INSTALL }, '2026-05-27', DAYS, TUNING).streak).toBe(3);
    expect(selectTodayState({ events, installDate: INSTALL }, '2026-05-31', DAYS, TUNING).streak).toBe(0);
  });
});
