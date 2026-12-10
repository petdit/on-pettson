import { STORAGE_KEYS } from '../src/config/storageKeys';
import { expect, test } from './fixtures';

const readInstallId = (page: import('@playwright/test').Page) =>
  page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEYS.installId);

test('first launch saves an install id in localStorage and reload keeps it', async ({ page }) => {
  // Seeds nothing: the app must create the id itself.
  await page.goto('/');

  await expect.poll(() => readInstallId(page)).toMatch(/\S/);
  const id = await readInstallId(page);
  expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

  await page.reload();
  await expect(page.getByTestId('screen-title-today')).toBeVisible();
  await expect.poll(() => readInstallId(page)).toBe(id);

  await page.goto('/profile');
  await expect(page.getByTestId('install-id')).toHaveText(id!);
  expect(await readInstallId(page)).toBe(id);
  await page.screenshot({ path: 'artifacts/M0/install-id.png', fullPage: true });
});
