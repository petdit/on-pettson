// The domain event log and install date, persisted through the repository interface.

import { STORAGE_KEYS } from '@/config/storageKeys';
import type { DomainEvent, LocalDate } from '@/domain/types';
import type { Repository } from '@/storage/repository';

/** The saved event log; [] when none. A corrupt log throws (never silently replaced). */
export async function loadEvents(repo: Repository): Promise<DomainEvent[]> {
  const raw = await repo.getItem(STORAGE_KEYS.events);
  if (raw === null) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error(`${STORAGE_KEYS.events} is not a JSON array`);
  return parsed as DomainEvent[];
}

export async function saveEvents(repo: Repository, events: readonly DomainEvent[]): Promise<void> {
  await repo.setItem(STORAGE_KEYS.events, JSON.stringify(events));
}

/** The saved install date, saving `today` on the first call. */
export async function ensureInstallDate(repo: Repository, today: LocalDate): Promise<LocalDate> {
  const saved = await repo.getItem(STORAGE_KEYS.installDate);
  if (saved) return saved;
  await repo.setItem(STORAGE_KEYS.installDate, today);
  return today;
}

/** The saved install date, or null before the first day open. */
export async function loadInstallDate(repo: Repository): Promise<LocalDate | null> {
  return (await repo.getItem(STORAGE_KEYS.installDate)) || null;
}
