import type { Page } from '@playwright/test';

import { TODAY_REFRESH_MS } from '../src/config/tuning';
import { expect, test } from './fixtures';

// M3 History, end to end: two bench sessions on different days, logged through the UI, show as
// two marked calendar days and two graph points; switched to lb, the 100 kg set reads "220.5 lb".

test.use({ timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone });

const MONDAY = new Date(2026, 5, 1, 18, 0); // 2026-06-01
const WEDNESDAY = new Date(2026, 5, 3, 18, 0); // 2026-06-03

async function logBenchSession(page: Page, weight: string, reps: string) {
  await page.getByTestId('template-ppl').click();
  await page.getByTestId('template-day-ppl-push').click();
  await expect(page).toHaveURL(/\/workout$/);
  await expect(page.getByTestId('exercise-0-name')).toHaveText('Bench Press');
  await page.getByTestId('set-0-0-weight').fill(weight);
  await page.getByTestId('set-0-0-reps').fill(reps);
  await page.getByTestId('set-0-0-complete').click();
  await expect(page.getByTestId('rest-overlay')).toBeVisible();
  await page.getByTestId('rest-skip').click();
  await expect(page.getByTestId('rest-overlay')).toHaveCount(0);
  await page.getByTestId('finish-workout').click();
  await expect(page).toHaveURL(/\/summary/);
  await page.getByTestId('summary-back').click();
  await expect(page).toHaveURL(/\/log$/);
}

test('M3 history: calendar marks, per-exercise graph, PR list, lb display', async ({ page }) => {
  await page.clock.install({ time: MONDAY });
  await page.goto('/log');

  await test.step('Monday: bench 100 kg x 5; Wednesday: bench 100 kg x 6', async () => {
    await logBenchSession(page, '100', '5');
    await page.clock.setSystemTime(WEDNESDAY);
    await page.clock.runFor(TODAY_REFRESH_MS);
    await logBenchSession(page, '100', '6');
  });

  await test.step('Switch to lb on Profile', async () => {
    await page.getByTestId('tab-profile').click();
    await page.getByTestId('units-toggle-lb').click();
    // Proven below: history weights read in lb.
  });

  await test.step('History calendar (current month = June 2026) marks both days, and only them', async () => {
    await page.getByTestId('tab-log').click();
    await page.getByTestId('open-history').click();
    await expect(page).toHaveURL(/\/history$/);
    await expect(page.getByTestId('calendar-month')).toHaveText('June 2026');
    await expect(page.getByTestId('calendar-mark-2026-06-01')).toBeVisible();
    await expect(page.getByTestId('calendar-mark-2026-06-03')).toBeVisible();
    await expect(page.getByTestId(/^calendar-mark-/)).toHaveCount(2);
  });

  await test.step('Month navigation: May has no marks, back to June has both', async () => {
    await page.getByTestId('calendar-prev').click();
    await expect(page.getByTestId('calendar-month')).toHaveText('May 2026');
    await expect(page.getByTestId('calendar-day-2026-05-01')).toBeVisible();
    await expect(page.getByTestId(/^calendar-mark-/)).toHaveCount(0);
    await page.getByTestId('calendar-next').click();
    await expect(page.getByTestId('calendar-month')).toHaveText('June 2026');
    await expect(page.getByTestId(/^calendar-mark-/)).toHaveCount(2);
  });

  await test.step('Tapping Monday shows its workout; the 100 kg set reads 220.5 lb', async () => {
    await page.getByTestId('calendar-day-2026-06-01').click();
    await expect(page.getByTestId('history-day-date')).toHaveText('2026-06-01');
    await expect(page.getByTestId('history-day-workout-0')).toContainText('Push');
    await expect(page.getByTestId('history-day-set-0-0')).toHaveText('Bench Press: 220.5 lb x 5');
    await expect(page.getByTestId('history-day-workout-1')).toHaveCount(0);
    await page.screenshot({ path: 'artifacts/M3/history-calendar-lb.png', fullPage: true });
  });

  await test.step('Bench graph has one point per session: two', async () => {
    await page.getByTestId('graph-exercise-bench_press').click();
    await expect(page.getByTestId('graph-title')).toContainText('Bench Press');
    await expect(page.getByTestId(/^graph-point-\d+$/)).toHaveCount(2);
    await expect(page.getByTestId('graph-latest')).toHaveText(`${(100 * (1 + 6 / 30) * 2.20462).toFixed(1)} lb`);
    await page.screenshot({ path: 'artifacts/M3/history-graph.png', fullPage: true });
  });

  await test.step('PR list: Wednesday bench (100 x 6 beats the 100 x 5 baseline), in lb', async () => {
    await expect(page.getByTestId(/^pr-row-\d+$/)).toHaveCount(1);
    await expect(page.getByTestId('pr-row-0')).toContainText('2026-06-03');
    await expect(page.getByTestId('pr-row-0')).toContainText('Bench Press');
    await expect(page.getByTestId('pr-row-0')).toContainText('220.5 lb x 6');
  });
});
