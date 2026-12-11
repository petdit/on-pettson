// Every persisted storage key. NO imports: the app and the Playwright fixture
// (e2e/fixtures.ts) both import this file, so it must load in either runtime.
// On web, async-storage keeps each key verbatim as a localStorage key.

export const STORAGE_KEYS = {
  /** Random per-install id, a raw string (not JSON). Seeds quest sets and missions. */
  installId: 'onlegday.installId',
  /** Local date 'YYYY-MM-DD' of the first app open, a raw string. Replay's startDate. */
  installDate: 'onlegday.installDate',
  /**
   * The domain event log: one JSON array of DomainEvent (src/domain/types.ts), append-only,
   * in the order things happened. Workouts, quest sets, side missions, quest taps, ...
   */
  events: 'onlegday.events',
  /** The in-progress workout (ActiveWorkout JSON), absent when none. */
  activeWorkout: 'onlegday.activeWorkout',
  /** Settings: weight unit shown and typed, raw string 'kg' | 'lb' (absent = default kg). */
  units: 'onlegday.units',
  /** Settings: companion pick, raw string 'bro' | 'sis' | 'neutral' (absent = default neutral). */
  companionPick: 'onlegday.companionPick',
  /** Settings: companion name, raw trimmed string ('' or absent = no name). */
  companionName: 'onlegday.companionName',
  /**
   * User-created templates (M3): one JSON array of Template (src/data/templates.ts), each with
   * a single day. User data, not results; built-in templates are never stored.
   */
  userTemplates: 'onlegday.userTemplates',
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];
