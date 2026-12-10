import { STORAGE_KEYS } from '@/config/storageKeys';
import type { Repository } from '@/storage/repository';

export type RandomBytes = (n: number) => Uint8Array;

/** crypto.getRandomValues where it exists (web), Math.random otherwise (RN without a polyfill). */
export const defaultRandomBytes: RandomBytes = (n) => {
  const bytes = new Uint8Array(n);
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c?.getRandomValues) {
    c.getRandomValues(bytes);
  } else {
    for (let i = 0; i < n; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
};

/** A v4-uuid-shaped id built from 16 random bytes. */
export function generateInstallId(randomBytes: RandomBytes = defaultRandomBytes): string {
  const b = randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40; // version 4
  b[8] = (b[8] & 0x3f) | 0x80; // RFC 4122 variant
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Returns the saved install id, generating and saving one on first launch. */
export async function ensureInstallId(
  repo: Repository,
  makeId: () => string = generateInstallId,
): Promise<string> {
  const saved = await repo.getItem(STORAGE_KEYS.installId);
  if (saved) return saved;
  const id = makeId();
  await repo.setItem(STORAGE_KEYS.installId, id);
  return id;
}
