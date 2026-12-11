// The app's settings store (AsyncStorage repository). Tests build their own with createSettingsStore.

import { useMemo } from 'react';

import type { CompanionIdentity } from '@/domain/companion';
import type { WeightUnit } from '@/domain/units';
import { createSettingsStore } from '@/state/settings-store';
import { repository } from '@/storage/async-storage-repository';

export const useSettingsStore = createSettingsStore({ repo: repository });

let started: Promise<void> | null = null;

/** App start: reads the saved settings once per JS runtime. */
export function startSettings(): Promise<void> {
  started ??= useSettingsStore.getState().hydrate();
  return started;
}

/** The weight unit to show and type in ('kg' until the saved setting is read). */
export function useUnits(): WeightUnit {
  return useSettingsStore((s) => s.units);
}

/** The companion's pick and name (neutral, no name until the saved setting is read). */
export function useCompanionIdentity(): CompanionIdentity {
  const pick = useSettingsStore((s) => s.companionPick);
  const name = useSettingsStore((s) => s.companionName);
  return useMemo(() => ({ pick, name }), [pick, name]);
}
