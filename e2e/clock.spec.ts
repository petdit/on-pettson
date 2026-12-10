import { expect, test } from './fixtures';

// The install time is built in the Node process's local timezone, so the browser must use the
// same one. Set it explicitly instead of relying on both defaulting to the system zone.
test.use({ timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone });

test('Profile shows the local date and rolls over at midnight', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 2, 1, 23, 59) }); // 2026-03-01 23:59 local
  await page.goto('/profile');

  await expect(page.getByTestId('today-date')).toHaveText('2026-03-01');

  // runFor fires every timer due in the window, so the app's refresh interval runs.
  await page.clock.runFor('02:00');
  await expect(page.getByTestId('today-date')).toHaveText('2026-03-02');

  await page.screenshot({ path: 'artifacts/M0/profile-date.png', fullPage: true });
});
