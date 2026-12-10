import { STORAGE_KEYS } from '../src/config/storageKeys';
import { expect, SEEDED_FLAG, test } from './fixtures';

const SEEDED_ID = 'seeded-install-id';

test.use({
  seed: { [STORAGE_KEYS.installId]: SEEDED_ID },
  seedRendered: { testId: 'install-id', text: SEEDED_ID },
});

test('the fixture seeds once, and reloads keep later writes', async ({ page }) => {
  // The fixture's goto waits for seedRendered: the seeded id is already rendered here.
  await page.goto('/profile');
  await expect(page.getByTestId('install-id')).toHaveText(SEEDED_ID);
  expect(await page.evaluate((flag) => window.sessionStorage.getItem(flag), SEEDED_FLAG)).toBe('1');

  // A later write (standing in for the app's own write) must survive a reload: the init script
  // runs again on reload, but the sessionStorage flag stops it rewriting the seed.
  await page.evaluate((key) => window.localStorage.setItem(key, 'written-after-seed'), STORAGE_KEYS.installId);
  await page.reload();
  await expect(page.getByTestId('install-id')).toHaveText('written-after-seed');
  expect(await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEYS.installId)).toBe(
    'written-after-seed',
  );
});
