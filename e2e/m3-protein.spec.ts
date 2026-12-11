import type { Page } from '@playwright/test';

import { STORAGE_KEYS } from '../src/config/storageKeys';
import { PROTEIN_QUICK_ADD_G, PROTEIN_TARGET_G, TUNING } from '../src/config/tuning';
import { expect, test } from './fixtures';

// PLAN M3 Done-when: protein quick-add up to the target completes the protein quest (the day's
// quest set, including "hit protein", is seeded through the M0 fixture). Taps below the target
// leave it open; the tap that reaches it completes it; further taps add no second quest line.

test.use({ timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone });

const MONDAY = new Date(2026, 5, 1, 18, 0); // 2026-06-01, a training day: hit_protein is not a fixed slot
const DATE = '2026-06-01';
const QUEST_LINE = `${DATE} Quest: Hit protein +${TUNING.points.quest}`;

test.use({
  seed: {
    [STORAGE_KEYS.installDate]: DATE,
    [STORAGE_KEYS.events]: [
      { type: 'quest_set_saved', date: DATE, questIds: ['log_workout', 'hit_protein', 'water_2l'] },
    ],
  },
  seedRendered: { testId: 'protein-quest-status', text: 'Hit protein: not yet' },
});

const BIG = Math.max(...PROTEIN_QUICK_ADD_G);
const SMALL = Math.min(...PROTEIN_QUICK_ADD_G);

async function tapAdd(page: Page, grams: number, expectedTotal: number) {
  await page.getByTestId(`protein-add-${grams}`).click();
  await expect(page.getByTestId('protein-progress')).toHaveText(`${expectedTotal} / ${PROTEIN_TARGET_G} g`);
}

/** Points history rows as "<date> <source> <points>". */
async function ledgerLines(page: Page): Promise<string[]> {
  await expect(page.getByTestId('points-history')).toBeVisible();
  const dates = await page.getByTestId(/^points-history-row-\d+-date$/).allTextContents();
  const sources = await page.getByTestId(/^points-history-row-\d+-source$/).allTextContents();
  const points = await page.getByTestId(/^points-history-row-\d+-points$/).allTextContents();
  return sources.map((s, i) => `${dates[i]} ${s} ${points[i]}`);
}

async function expectQuestLineCount(page: Page, n: number) {
  await page.getByTestId('tab-profile').click();
  await expect.poll(async () => (await ledgerLines(page)).filter((l) => l === QUEST_LINE).length).toBe(n);
}

test('M3 protein: quick-add up to the target completes the seeded hit protein quest, once', async ({ page }) => {
  await page.clock.install({ time: MONDAY });
  await page.goto('/log');
  await expect(page.getByTestId('protein-progress')).toHaveText(`0 / ${PROTEIN_TARGET_G} g`);

  let total = 0;
  await test.step('taps below the target: counter goes up, quest stays open', async () => {
    while (total + BIG < PROTEIN_TARGET_G) {
      total += BIG;
      await tapAdd(page, BIG, total);
      await expect(page.getByTestId('protein-quest-status')).toHaveText('Hit protein: not yet');
    }
    while (total + SMALL < PROTEIN_TARGET_G) {
      total += SMALL;
      await tapAdd(page, SMALL, total);
      await expect(page.getByTestId('protein-quest-status')).toHaveText('Hit protein: not yet');
    }
    expect(total).toBeGreaterThan(0);
    await page.screenshot({ path: 'artifacts/M3/protein-before-target.png', fullPage: true });
    await expectQuestLineCount(page, 0);
    await page.getByTestId('tab-log').click();
  });

  await test.step('the tap that reaches the target completes the quest', async () => {
    total += SMALL;
    await tapAdd(page, SMALL, total);
    expect(total).toBeGreaterThanOrEqual(PROTEIN_TARGET_G);
    await expect(page.getByTestId('protein-quest-status')).toHaveText(`Hit protein: done +${TUNING.points.quest}`);
    await page.screenshot({ path: 'artifacts/M3/protein-quest-done.png', fullPage: true });
  });

  await test.step('a further tap adds grams but no second quest line', async () => {
    total += BIG;
    await tapAdd(page, BIG, total);
    await expectQuestLineCount(page, 1);
    await page.screenshot({ path: 'artifacts/M3/protein-points-history.png', fullPage: true });
  });
});
