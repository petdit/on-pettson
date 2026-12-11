import { create, type StoreApi, type UseBoundStore } from 'zustand';

import { STORAGE_KEYS } from '@/config/storageKeys';
import { COMPANION_NAME_MAX_LENGTH, DEFAULT_COMPANION_PICK, DEFAULT_WEIGHT_UNIT } from '@/config/tuning';
import { isCompanionPick, parseCompanionName, type CompanionPick } from '@/domain/companion';
import { isWeightUnit, type WeightUnit } from '@/domain/units';
import type { Repository } from '@/storage/repository';

export interface SettingsStoreDeps {
  readonly repo: Repository;
}

export interface SettingsStoreState {
  /** Weight unit shown and typed. Weights are stored in kg regardless. */
  readonly units: WeightUnit;
  /** Companion picked: Bro, Sis or neutral (neutral until picked). */
  readonly companionPick: CompanionPick;
  /** Companion name, trimmed; '' = no name. */
  readonly companionName: string;
  /** True once the saved settings have been read (hydrate). */
  readonly hydrated: boolean;
  /** Read the saved settings (app start). A value set meanwhile wins over the saved one. */
  hydrate(): Promise<void>;
  /** Switch the unit and save it. Rejects if the save fails (the unit stays switched this session). */
  setUnits(units: WeightUnit): Promise<void>;
  /**
   * Set the companion pick and name (trimmed, see parseCompanionName) and save both. Rejects
   * without changing anything for an unknown pick or a name over COMPANION_NAME_MAX_LENGTH;
   * rejects if the save fails (the values stay set this session).
   */
  setCompanion(pick: CompanionPick, name: string): Promise<void>;
}

export type SettingsStore = UseBoundStore<StoreApi<SettingsStoreState>>;

/** Settings (Run 1: units, companion pick and name), persisted through the repository. */
export function createSettingsStore(deps: SettingsStoreDeps): SettingsStore {
  let unitsChanged = false;
  let companionChanged = false;
  let writes: Promise<void> = Promise.resolve();

  const enqueue = (write: () => Promise<void>): Promise<void> => {
    const w = writes.then(write);
    writes = w.catch(() => undefined); // the queue survives a failed write
    return w;
  };

  return create<SettingsStoreState>()((set) => ({
    units: DEFAULT_WEIGHT_UNIT,
    companionPick: DEFAULT_COMPANION_PICK,
    companionName: '',
    hydrated: false,
    hydrate: async () => {
      const [rawUnits, rawPick, rawName] = await Promise.all([
        deps.repo.getItem(STORAGE_KEYS.units),
        deps.repo.getItem(STORAGE_KEYS.companionPick),
        deps.repo.getItem(STORAGE_KEYS.companionName),
      ]);
      if (!unitsChanged && isWeightUnit(rawUnits)) set({ units: rawUnits });
      if (!companionChanged) {
        if (isCompanionPick(rawPick)) set({ companionPick: rawPick });
        const name = rawName === null ? null : parseCompanionName(rawName, COMPANION_NAME_MAX_LENGTH);
        if (name !== null) set({ companionName: name });
      }
      set({ hydrated: true });
    },
    setUnits: (units) => {
      unitsChanged = true;
      set({ units });
      return enqueue(() => deps.repo.setItem(STORAGE_KEYS.units, units));
    },
    setCompanion: (pick, rawName) => {
      if (!isCompanionPick(pick)) return Promise.reject(new Error(`unknown companion pick: ${String(pick)}`));
      const name = parseCompanionName(rawName, COMPANION_NAME_MAX_LENGTH);
      if (name === null) {
        return Promise.reject(new Error(`companion name longer than ${COMPANION_NAME_MAX_LENGTH} characters`));
      }
      companionChanged = true;
      set({ companionPick: pick, companionName: name });
      return enqueue(async () => {
        await deps.repo.setItem(STORAGE_KEYS.companionPick, pick);
        await deps.repo.setItem(STORAGE_KEYS.companionName, name);
      });
    },
  }));
}
