import { STORAGE_KEYS } from '@/config/storageKeys';
import type { DomainEvent } from '@/domain/types';
import { ensureInstallDate, loadEvents, saveEvents } from '@/storage/event-log';
import type { Repository } from '@/storage/repository';

function memoryRepo(initial: Record<string, string> = {}): Repository & { data: Map<string, string> } {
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

describe('event log storage', () => {
  it('no saved log: an empty list', async () => {
    expect(await loadEvents(memoryRepo())).toEqual([]);
  });

  it('round-trips events as one JSON array under the events key', async () => {
    const repo = memoryRepo();
    const events: DomainEvent[] = [
      { type: 'quest_set_saved', date: '2026-06-01', questIds: ['log_workout'] },
      { type: 'workout_finished', date: '2026-06-01', sets: [{ exerciseId: 'bench_press', weightKg: 60, reps: 8 }] },
    ];
    await saveEvents(repo, events);
    expect(JSON.parse(repo.data.get(STORAGE_KEYS.events)!)).toEqual(events);
    expect(await loadEvents(repo)).toEqual(events);
  });

  it('a corrupt log throws instead of being silently replaced', async () => {
    await expect(loadEvents(memoryRepo({ [STORAGE_KEYS.events]: '{not json' }))).rejects.toThrow();
    await expect(loadEvents(memoryRepo({ [STORAGE_KEYS.events]: '{"a":1}' }))).rejects.toThrow();
  });

  it('ensureInstallDate saves the first date and keeps it afterwards', async () => {
    const repo = memoryRepo();
    expect(await ensureInstallDate(repo, '2026-06-01')).toBe('2026-06-01');
    expect(await ensureInstallDate(repo, '2026-06-05')).toBe('2026-06-01');
    expect(repo.data.get(STORAGE_KEYS.installDate)).toBe('2026-06-01');
  });
});
