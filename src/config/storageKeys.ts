// Every persisted storage key. NO imports: the app and the Playwright fixture
// (e2e/fixtures.ts) both import this file, so it must load in either runtime.
// On web, async-storage keeps each key verbatim as a localStorage key.

export const STORAGE_KEYS = {
  /** Random per-install id, a raw string (not JSON). Seeds quest sets and missions. */
  installId: 'onlegday.installId',
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];
