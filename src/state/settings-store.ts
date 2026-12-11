import { create, type StoreApi, type UseBoundStore } from 'zustand';

import { STORAGE_KEYS } from '@/config/storageKeys';
import { DEFAULT_WEIGHT_UNIT } from '@/config/tuning';
import { isWeightUnit, type WeightUnit } from '@/domain/units';
import type { Repository } from '@/storage/repository';

export interface SettingsStoreDeps {
  readonly repo: Repository;
}

export interface SettingsStoreState {
  /** Weight unit shown and typed. Weights are stored in kg regardless. */
  readonly units: WeightUnit;
  /** True once the saved settings have been read (hydrate). */
  readonly hydrated: boolean;
  /** Read the saved settings (app start). A value set meanwhile wins over the saved one. */
  hydrate(): Promise<void>;
  /** Switch the unit and save it. Rejects if the save fails (the unit stays switched this session). */
  setUnits(units: WeightUnit): Promise<void>;
}

export type SettingsStore = UseBoundStore<StoreApi<SettingsStoreState>>;

/** Settings (Run 1: the units toggle), persisted through the repository. */
export function createSettingsStore(deps: SettingsStoreDeps): SettingsStore {
  let changed = false;
  let writes: Promise<void> = Promise.resolve();

  return create<SettingsStoreState>()((set) => ({
    units: DEFAULT_WEIGHT_UNIT,
    hydrated: false,
    hydrate: async () => {
      const raw = await deps.repo.getItem(STORAGE_KEYS.units);
      if (!changed && isWeightUnit(raw)) set({ units: raw });
      set({ hydrated: true });
    },
    setUnits: (units) => {
      changed = true;
      set({ units });
      const write = writes.then(() => deps.repo.setItem(STORAGE_KEYS.units, units));
      writes = write.catch(() => undefined); // the queue survives a failed write
      return write;
    },
  }));
}
