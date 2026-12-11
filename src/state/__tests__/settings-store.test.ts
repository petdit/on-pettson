import { STORAGE_KEYS } from '@/config/storageKeys';
import { COMPANION_NAME_MAX_LENGTH, DEFAULT_COMPANION_PICK, DEFAULT_WEIGHT_UNIT } from '@/config/tuning';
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

describe('settings store: companion pick and name', () => {
  it('defaults to neutral with no name, before and after hydrating an empty store', async () => {
    const store = createSettingsStore({ repo: memoryRepo() });
    expect(store.getState().companionPick).toBe(DEFAULT_COMPANION_PICK);
    expect(store.getState().companionName).toBe('');
    await store.getState().hydrate();
    expect(store.getState().companionPick).toBe('neutral');
    expect(store.getState().companionName).toBe('');
  });

  it('setCompanion saves the pick and the trimmed name as raw strings; a relaunch reads them back', async () => {
    const repo = memoryRepo();
    const store = createSettingsStore({ repo });
    await store.getState().setCompanion('sis', '  Gains   Goblin ');
    expect(store.getState().companionPick).toBe('sis');
    expect(store.getState().companionName).toBe('Gains Goblin');
    expect(repo.data.get(STORAGE_KEYS.companionPick)).toBe('sis');
    expect(repo.data.get(STORAGE_KEYS.companionName)).toBe('Gains Goblin');

    const relaunched = createSettingsStore({ repo });
    await relaunched.getState().hydrate();
    expect(relaunched.getState().companionPick).toBe('sis');
    expect(relaunched.getState().companionName).toBe('Gains Goblin');
  });

  it('a blank name saves as no name', async () => {
    const repo = memoryRepo();
    const store = createSettingsStore({ repo });
    await store.getState().setCompanion('bro', 'Ron');
    await store.getState().setCompanion('bro', '   ');
    expect(store.getState().companionName).toBe('');
    expect(repo.data.get(STORAGE_KEYS.companionName)).toBe('');
  });

  it('a name over the limit rejects and changes nothing (state or storage)', async () => {
    const repo = memoryRepo();
    const store = createSettingsStore({ repo });
    await store.getState().setCompanion('sis', 'Ron');
    await expect(
      store.getState().setCompanion('bro', 'x'.repeat(COMPANION_NAME_MAX_LENGTH + 1)),
    ).rejects.toThrow(/name/i);
    expect(store.getState().companionPick).toBe('sis');
    expect(store.getState().companionName).toBe('Ron');
    expect(repo.data.get(STORAGE_KEYS.companionPick)).toBe('sis');
    expect(repo.data.get(STORAGE_KEYS.companionName)).toBe('Ron');
  });

  it('an unknown pick rejects and changes nothing', async () => {
    const repo = memoryRepo();
    const store = createSettingsStore({ repo });
    await expect(store.getState().setCompanion('dude' as never, 'Ron')).rejects.toThrow(/pick/i);
    expect(store.getState().companionPick).toBe('neutral');
    expect(repo.data.has(STORAGE_KEYS.companionPick)).toBe(false);
  });

  it('unknown or over-long saved values fall back to the defaults', async () => {
    const store = createSettingsStore({
      repo: memoryRepo({
        [STORAGE_KEYS.companionPick]: 'Bro',
        [STORAGE_KEYS.companionName]: 'x'.repeat(COMPANION_NAME_MAX_LENGTH + 1),
      }),
    });
    await store.getState().hydrate();
    expect(store.getState().companionPick).toBe('neutral');
    expect(store.getState().companionName).toBe('');
  });

  it('a pick made before hydrate finishes is not overwritten by the saved one', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const base = memoryRepo({ [STORAGE_KEYS.companionPick]: 'bro', [STORAGE_KEYS.companionName]: 'Old' });
    const repo: Repository = {
      ...base,
      getItem: async (k) => {
        await gate;
        return base.getItem(k);
      },
    };
    const store = createSettingsStore({ repo });
    const hydrating = store.getState().hydrate();
    await store.getState().setCompanion('sis', 'New');
    release();
    await hydrating;
    expect(store.getState().companionPick).toBe('sis');
    expect(store.getState().companionName).toBe('New');
  });

  it('a failed write rejects; a later setCompanion still saves', async () => {
    const repo = memoryRepo();
    const ok = repo.setItem;
    let fail = true;
    repo.setItem = async (k, v) => {
      if (fail) throw new Error('disk full');
      return ok(k, v);
    };
    const store = createSettingsStore({ repo });
    await expect(store.getState().setCompanion('sis', 'Ron')).rejects.toThrow('disk full');
    fail = false;
    await store.getState().setCompanion('sis', 'Ron');
    expect(repo.data.get(STORAGE_KEYS.companionPick)).toBe('sis');
    expect(repo.data.get(STORAGE_KEYS.companionName)).toBe('Ron');
  });

  it('units and companion are independent', async () => {
    const repo = memoryRepo();
    const store = createSettingsStore({ repo });
    await store.getState().setUnits('lb');
    await store.getState().setCompanion('sis', '');
    const relaunched = createSettingsStore({ repo });
    await relaunched.getState().hydrate();
    expect(relaunched.getState().units).toBe('lb');
    expect(relaunched.getState().companionPick).toBe('sis');
  });
});
