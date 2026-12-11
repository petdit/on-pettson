import { expect, test } from './fixtures';

test.use({ timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone });

// Smoke for the Log routes on web (the hidden workout/summary routes exist and navigate).
// The M2 Done-when e2e (points, PRs, second session) builds on these testIDs.
test('start PPL Push, log a set, rest, finish to the summary route', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 5, 1, 18, 0) }); // Monday
  await page.goto('/log');

  await page.getByTestId('template-ppl').click();
  await page.getByTestId('template-day-ppl-push').click();
  await expect(page).toHaveURL(/\/workout$/);
  await expect(page.getByTestId('exercise-0-name')).toHaveText('Bench Press');
  await expect(page.getByTestId('set-0-0-last')).toHaveText('-');

  await page.getByTestId('set-0-0-weight').fill('60');
  await page.getByTestId('set-0-0-reps').fill('5');
  // Plate calculator for the row: 60 kg on a 20 kg bar is one 20 per side.
  await page.getByTestId('set-0-0-plates').click();
  await expect(page.getByTestId('plates-per-side')).toHaveText('Per side: 20');
  await page.getByTestId('plates-close').click();
  await expect(page.getByTestId('plates-panel')).toHaveCount(0);
  await page.getByTestId('set-0-0-complete').click();
  await expect(page.getByTestId('rest-overlay')).toBeVisible();
  await page.clock.runFor('00:10');
  await expect(page.getByTestId('rest-remaining')).toHaveText('1:20');
  await page.getByTestId('rest-skip').click();
  await expect(page.getByTestId('rest-overlay')).toHaveCount(0);

  await page.getByTestId('finish-workout').click();
  await expect(page).toHaveURL(/\/summary/);
  await expect(page.getByTestId('screen-title-summary')).toHaveText('Workout done');
  await expect(page.getByTestId('summary-workout-id')).not.toBeEmpty();
  await page.screenshot({ path: 'artifacts/M2/log-flow-summary.png', fullPage: true });

  await page.getByTestId('summary-back').click();
  await expect(page).toHaveURL(/\/log$/);
  await expect(page.getByTestId('screen-title-log')).toHaveText('Log');
  await expect(page.getByTestId('recent-workout-0')).toContainText('Push');
  await page.getByTestId('tab-profile').click();
  await expect(page.getByTestId('screen-title-profile')).toHaveText('Profile');

  // Units toggle: lb re-shows the stored 300 kg volume (60 x 5) as 661.4 lb.
  await page.getByTestId('units-toggle-lb').click();
  await page.getByTestId('tab-log').click();
  await expect(page.getByTestId('recent-workout-0')).toContainText('661.4 lb');
});
