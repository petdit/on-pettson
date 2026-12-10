// Shared Playwright fixture. EVERY spec imports `test` and `expect` from here.
//
// Seeding (PLAN M0):
//   test.use({
//     seed: { [STORAGE_KEYS.someKey]: value },        // string as-is, anything else JSON.stringify'd
//     seedRendered: { testId: 'some-test-id', text: 'seeded value' },  // where a seeded value shows
//   });
// - `seed` is merged over DEFAULT_SEED (empty in M0; M6 adds "onboarded").
// - If the merged seed is non-empty, an init script writes it to localStorage before the app
//   loads. It writes once per test: a sessionStorage flag (survives reloads in the same tab)
//   makes later navigations skip it, so reloads keep the app's own writes.
// - After writing, the fixture waits for a seeded value to render: the FIRST `page.goto` of the
//   test waits until getByTestId(testId) has that text before returning. So goto a route where
//   the seeded value shows. A non-empty seed with no `seedRendered` is an error.
//   The wait wraps the first `page.goto` ONLY (not reload, click or waitForURL), so a seeded
//   spec must start with `page.goto`. e2e/seed.spec.ts reads the DOM without waiting right
//   after goto, so it fails if this wait is removed.
//   (Data, not a callback: test.use treats a function value as a fixture override.)
import { test as base, expect } from '@playwright/test';

import { STORAGE_KEYS } from '../src/config/storageKeys';

export type Seed = Record<string, unknown>;
export type SeedRendered = { testId: string; text: string };

type SeedOptions = {
  seed: Seed;
  seedRendered: SeedRendered | undefined;
};

/** Seeded into every test. M6 adds the onboarded flag (and a default seedRendered for it). */
export const DEFAULT_SEED: Seed = {};
const DEFAULT_SEED_RENDERED: SeedRendered | undefined = undefined;

/** sessionStorage flag set once the seed has been written for this test's tab. */
export const SEEDED_FLAG = 'e2e.seeded';

const KNOWN_KEYS = new Set<string>(Object.values(STORAGE_KEYS));

export const test = base.extend<SeedOptions>({
  seed: [{}, { option: true }],
  seedRendered: [undefined, { option: true }],

  // Second arg is Playwright's `use`, renamed so the React hooks lint rule does not misfire.
  page: async ({ page, seed, seedRendered }, provide) => {
    const merged: Seed = { ...DEFAULT_SEED, ...seed };
    const keys = Object.keys(merged);

    if (keys.length > 0) {
      const unknown = keys.filter((k) => !KNOWN_KEYS.has(k));
      if (unknown.length > 0) {
        throw new Error(`Seed keys not in src/config/storageKeys.ts: ${unknown.join(', ')}`);
      }
      const ready = seedRendered ?? DEFAULT_SEED_RENDERED;
      if (!ready) throw new Error('A non-empty seed needs seedRendered (see e2e/fixtures.ts).');

      const entries = Object.fromEntries(
        keys.map((k) => [k, typeof merged[k] === 'string' ? merged[k] : JSON.stringify(merged[k])]),
      ) as Record<string, string>;

      await page.addInitScript(
        ({ entries, flag }) => {
          if (window.sessionStorage.getItem(flag)) return;
          for (const [k, v] of Object.entries(entries)) window.localStorage.setItem(k, v);
          window.sessionStorage.setItem(flag, '1');
        },
        { entries, flag: SEEDED_FLAG },
      );

      const goto = page.goto.bind(page);
      let waited = false;
      page.goto = async (url, options) => {
        const response = await goto(url, options);
        if (!waited) {
          waited = true;
          await expect(page.getByTestId(ready.testId)).toHaveText(ready.text);
        }
        return response;
      };
    }

    await provide(page);
  },
});

export { expect };
