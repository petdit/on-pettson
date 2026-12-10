import { create } from 'zustand';

import { ensureInstallId } from '@/storage/install-id';
import type { Repository } from '@/storage/repository';

type InstallIdState = { installId: string | null };

/** In-memory mirror of the saved install id (the repository is the source of truth). */
export const useInstallIdStore = create<InstallIdState>()(() => ({ installId: null }));

/** Ensure the id exists in storage, then publish it to the store. */
export async function loadInstallId(repo: Repository): Promise<string> {
  const id = await ensureInstallId(repo);
  useInstallIdStore.setState({ installId: id });
  return id;
}

let started: Promise<string> | null = null;

/** App start: runs loadInstallId once per JS runtime (StrictMode double effects included). */
export function startInstallId(repo: Repository): Promise<string> {
  started ??= loadInstallId(repo);
  return started;
}
