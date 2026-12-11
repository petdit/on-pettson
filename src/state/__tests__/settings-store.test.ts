import { STORAGE_KEYS } from '@/config/storageKeys';
import { DEFAULT_WEIGHT_UNIT } from '@/config/tuning';
import { createSettingsStore } from '@/state/settings-store';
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

describe('settings store: units', () => {
  it('defaults to kg before and after hydrating an empty store', async () => {
    expect(DEFAULT_WEIGHT_UNIT).toBe('kg');
    const store = createSettingsStore({ repo: memoryRepo() });
    expect(store.getState().units).toBe('kg');
    expect(store.getState().hydrated).toBe(false);
    await store.getState().hydrate();
    expect(store.getState().units).toBe('kg');
    expect(store.getState().hydrated).toBe(true);
  });

  it('setUnits saves the unit as a raw string under the units key', async () => {
    const repo = memoryRepo();
    const store = createSettingsStore({ repo });
    await store.getState().setUnits('lb');
    expect(store.getState().units).toBe('lb');
    expect(repo.data.get(STORAGE_KEYS.units)).toBe('lb');
  });

  it('a new store (next app launch) reads the saved unit back', async () => {
    const repo = memoryRepo();
    await createSettingsStore({ repo }).getState().setUnits('lb');
    const relaunched = createSettingsStore({ repo });
    await relaunched.getState().hydrate();
    expect(relaunched.getState().units).toBe('lb');

    await relaunched.getState().setUnits('kg');
    const again = createSettingsStore({ repo });
    await again.getState().hydrate();
    expect(again.getState().units).toBe('kg');
  });

  it('an unknown saved value falls back to kg', async () => {
    const store = createSettingsStore({ repo: memoryRepo({ [STORAGE_KEYS.units]: 'stone' }) });
    await store.getState().hydrate();
    expect(store.getState().units).toBe('kg');
  });

  it('a unit picked before hydrate finishes is not overwritten by the saved one', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const base = memoryRepo({ [STORAGE_KEYS.units]: 'kg' });
    const repo: Repository = {
      ...base,
      getItem: async (k) => {
        await gate;
        return base.getItem(k);
      },
    };
    const store = createSettingsStore({ repo });
    const hydrating = store.getState().hydrate();
    await store.getState().setUnits('lb');
    release();
    await hydrating;
    expect(store.getState().units).toBe('lb');
    expect(base.data.get(STORAGE_KEYS.units)).toBe('lb');
  });
});

describe('settings store: a failed write', () => {
  it('setUnits rejects (not a silent success) and a later setUnits still saves', async () => {
    const repo = memoryRepo();
    const ok = repo.setItem;
    let fail = true;
    repo.setItem = async (k, v) => {
      if (fail) throw new Error('disk full');
      return ok(k, v);
    };
    const store = createSettingsStore({ repo });
    await expect(store.getState().setUnits('lb')).rejects.toThrow('disk full');
    expect(repo.data.has(STORAGE_KEYS.units)).toBe(false);
    fail = false;
    await store.getState().setUnits('lb');
    expect(repo.data.get(STORAGE_KEYS.units)).toBe('lb');
  });
});
