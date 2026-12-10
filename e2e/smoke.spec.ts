import { expect, test } from './fixtures';

test('app renders at /', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#root')).not.toBeEmpty();
  await expect(page.locator('#root')).toBeVisible();
  await page.screenshot({ path: 'artifacts/M0/smoke.png', fullPage: true });
});
