import type { Page } from '@playwright/test';

import { TODAY_REFRESH_MS } from '../src/config/tuning';
import { expect, test } from './fixtures';

// PLAN M2 Done-when, end to end: workout points once a day, PRs from the second session on, and
// last session's numbers beside each set. Assertions read visible text only (summary, Points
// history on Profile, the workout's "Last time" column).

test.use({ timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone });

const MONDAY = new Date(2026, 5, 1, 18, 0); // 2026-06-01, Mon: a default training day
const WEDNESDAY = new Date(2026, 5, 3, 18, 0); // 2026-06-03, Wed: a default training day

/** Session 1 bench sets, in order. Session 2 must show exactly these beside its sets. */
const SESSION_1_BENCH = [
  { weight: '60', reps: '8', shown: '60 kg x 8' },
  { weight: '62.5', reps: '6', shown: '62.5 kg x 6' },
  { weight: '65', reps: '5', shown: '65 kg x 5' },
];

async function logSet(page: Page, exercise: number, set: number, weight: string, reps: string) {
  await page.getByTestId(`set-${exercise}-${set}-weight`).fill(weight);
  await page.getByTestId(`set-${exercise}-${set}-reps`).fill(reps);
  await page.getByTestId(`set-${exercise}-${set}-complete`).click();
  // The rest overlay covers the screen: skip it before the next tap.
  await expect(page.getByTestId('rest-overlay')).toBeVisible();
  await page.getByTestId('rest-skip').click();
  await expect(page.getByTestId('rest-overlay')).toHaveCount(0);
}

async function startTemplateDay(page: Page, templateId: string, dayId: string) {
  await page.getByTestId(`template-${templateId}`).click();
  await page.getByTestId(`template-day-${templateId}-${dayId}`).click();
  await expect(page).toHaveURL(/\/workout$/);
}

async function finish(page: Page) {
  await page.getByTestId('finish-workout').click();
  await expect(page).toHaveURL(/\/summary/);
}

/** Points history rows as "<date> <source> <points>", newest first. */
async function ledgerLines(page: Page): Promise<string[]> {
  await expect(page.getByTestId('points-history')).toBeVisible();
  const dates = await page.getByTestId(/^points-history-row-\d+-date$/).allTextContents();
  const sources = await page.getByTestId(/^points-history-row-\d+-source$/).allTextContents();
  const points = await page.getByTestId(/^points-history-row-\d+-points$/).allTextContents();
  return sources.map((s, i) => `${dates[i]} ${s} ${points[i]}`);
}

function countLines(lines: readonly string[], line: string): number {
  return lines.filter((l) => l === line).length;
}

async function expectLineCount(page: Page, line: string, n: number) {
  await expect.poll(async () => countLines(await ledgerLines(page), line), { message: line }).toBe(n);
}

/** All workout (+30) lines, any date. */
async function expectWorkoutLineCount(page: Page, n: number) {
  await expect
    .poll(async () => (await ledgerLines(page)).filter((l) => / Workout \+30$/.test(l)).length)
    .toBe(n);
}

test('M2 Log core: +30 once a day, PR on a later heavier session, last session numbers', async ({ page }) => {
  await page.clock.install({ time: MONDAY });
  await page.goto('/log');

  await test.step('Monday: Push day, 3 bench sets, finish -> +30, no PR (first-ever session)', async () => {
    await startTemplateDay(page, 'ppl', 'push');
    await expect(page.getByTestId('exercise-0-name')).toHaveText('Bench Press');
    for (const [s, set] of SESSION_1_BENCH.entries()) {
      await expect(page.getByTestId(`set-0-${s}-last`)).toHaveText('-');
      await logSet(page, 0, s, set.weight, set.reps);
    }
    await finish(page);

    await expect(page.getByTestId('summary-workout-points')).toHaveText('+30');
    await expect(page.getByTestId('summary-prs-none')).toBeVisible();
    await expect(page.getByTestId('pr-celebration')).toHaveCount(0);
    await page.screenshot({ path: 'artifacts/M2/summary-plus-30.png', fullPage: true });
  });

  await test.step('Points history has the +30 workout line and the +10 quest line', async () => {
    await page.getByTestId('summary-back').click();
    await expect(page).toHaveURL(/\/log$/);
    await page.getByTestId('tab-profile').click();
    await expectLineCount(page, '2026-06-01 Workout +30', 1);
    await expectLineCount(page, '2026-06-01 Quest: Log a workout +10', 1);
  });

  await test.step('Monday, second workout: not awarded, and no second +30 line', async () => {
    await page.getByTestId('tab-log').click();
    // A different day of the template, so bench's last session stays the first workout.
    await startTemplateDay(page, 'ppl', 'pull');
    await expect(page.getByTestId('exercise-0-name')).toHaveText('Deadlift');
    await logSet(page, 0, 0, '100', '5');
    await finish(page);

    await expect(page.getByTestId('summary-workout-points')).toHaveText('+0 (already logged today)');
    await expect(page.getByTestId('summary-prs-none')).toBeVisible();

    await page.getByTestId('summary-back').click();
    await page.getByTestId('tab-profile').click();
    await expectWorkoutLineCount(page, 1);
    await expectLineCount(page, '2026-06-01 Quest: Log a workout +10', 1);
  });

  await page.clock.setSystemTime(WEDNESDAY);
  // Let mounted screens' date refresh interval run once, as it would after a real day passes.
  await page.clock.runFor(TODAY_REFRESH_MS);

  await test.step("Wednesday: Push day shows Monday's bench numbers beside each set", async () => {
    await page.getByTestId('tab-log').click();
    await startTemplateDay(page, 'ppl', 'push');
    await expect(page.getByTestId('exercise-0-name')).toHaveText('Bench Press');
    for (const [s, set] of SESSION_1_BENCH.entries()) {
      await expect(page.getByTestId(`set-0-${s}-last`)).toHaveText(set.shown);
    }
    await page.screenshot({ path: 'artifacts/M2/last-session-numbers.png', fullPage: true });
  });

  await test.step('Wednesday: a heavier bench set -> PR celebration and a +50 PR line', async () => {
    await logSet(page, 0, 0, '70', '5'); // est. 1RM 81.7 kg > Monday's best (65 x 5: 75.8 kg)
    await finish(page);

    await expect(page.getByTestId('pr-celebration')).toBeVisible();
    await expect(page.getByTestId('summary-pr-bench_press')).toBeVisible();
    await expect(page.getByTestId('summary-workout-points')).toHaveText('+30');
    await page.screenshot({ path: 'artifacts/M2/pr-celebration.png', fullPage: true });

    await page.getByTestId('summary-back').click();
    await page.getByTestId('tab-profile').click();
    await expectLineCount(page, '2026-06-03 PR: Bench Press +50', 1);
    await expectLineCount(page, '2026-06-03 Workout +30', 1);
    await expectWorkoutLineCount(page, 2);
    await expect(page.getByTestId('today-date')).toHaveText('2026-06-03');
    await page.screenshot({ path: 'artifacts/M2/points-history.png', fullPage: true });
  });
});
