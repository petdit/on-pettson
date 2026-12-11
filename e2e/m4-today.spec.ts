import type { Page } from '@playwright/test';

import { STORAGE_KEYS } from '../src/config/storageKeys';
import { TODAY_REFRESH_MS, TUNING } from '../src/config/tuning';
import type { DomainEvent } from '../src/domain/types';
import { expect, test } from './fixtures';
import { loadScenario, scenarioSource } from './m1-scenario';

// PLAN M4 Done-when, end to end, reading visible text only (Today, the companion page, Points
// history on Profile). Past state and quest sets are seeded through the M0 fixture.

test.use({ timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone });

/** Local time (default 18:00) on 2026-06-<d> (June 2026: the 1st is a Monday). */
const june = (d: number, hour = 18) => new Date(2026, 5, d, hour, 0);
const date = (d: number) => `2026-06-${String(d).padStart(2, '0')}`;

const questSet = (d: number, questIds: string[]): DomainEvent => ({ type: 'quest_set_saved', date: date(d), questIds });
const tap = (d: number, questId: string): DomainEvent => ({ type: 'quest_completed', date: date(d), questId, via: 'tap' });

/** Points history rows as "<date> <source> <points>", newest first. */
async function ledgerLines(page: Page): Promise<string[]> {
  await expect(page.getByTestId('points-history')).toBeVisible();
  const dates = await page.getByTestId(/^points-history-row-\d+-date$/).allTextContents();
  const sources = await page.getByTestId(/^points-history-row-\d+-source$/).allTextContents();
  const points = await page.getByTestId(/^points-history-row-\d+-points$/).allTextContents();
  return sources.map((s, i) => `${dates[i]} ${s} ${points[i]}`);
}

/** Move the app's clock to `to` and let its day refresh run. */
async function moveClock(page: Page, to: Date) {
  await page.clock.setSystemTime(to);
  await page.clock.runFor(TODAY_REFRESH_MS);
}

test.describe('M4 all quests done', () => {
  // Wed 2026-06-03 (training day). Install Mon 06-01: a seeded past day with all quests and a
  // workout, so the ledger has more than today's lines. Today: two honor quests + log_workout.
  const PAST_WORKOUT: DomainEvent = {
    type: 'workout_finished',
    date: date(1),
    id: 'seed-workout-1',
    sets: [{ exerciseId: 'bench_press', weightKg: 60, reps: 5 }],
  };
  test.use({
    seed: {
      [STORAGE_KEYS.installDate]: date(1),
      [STORAGE_KEYS.events]: [
        questSet(1, ['water_2l', 'gym_meme', 'make_bed']),
        tap(1, 'water_2l'),
        tap(1, 'gym_meme'),
        tap(1, 'make_bed'),
        PAST_WORKOUT,
        questSet(3, ['log_workout', 'water_2l', 'gym_meme']),
      ],
    },
    seedRendered: { testId: 'today-bonus', text: `All done bonus +${TUNING.points.allQuestsBonus}: 0 of 3 done` },
  });

  test('complete all quests -> +25 line and celebration; balance equals the ledger sum', async ({ page }) => {
    await page.clock.install({ time: june(3) });
    await page.goto('/');

    await test.step('tap the honor-system quests', async () => {
      await page.getByTestId('quest-water_2l').click();
      await page.getByTestId('quest-gym_meme').click();
      await expect(page.getByTestId('today-bonus')).toHaveText(`All done bonus +${TUNING.points.allQuestsBonus}: 2 of 3 done`);
      await expect(page.getByTestId('today-celebration')).toHaveCount(0);
      await page.screenshot({ path: 'artifacts/M4/today-2-of-3.png', fullPage: true });
    });

    await test.step('log_workout completes from a real workout started on Today', async () => {
      await page.getByTestId('start-workout').click();
      await expect(page).toHaveURL(/\/workout$/);
      await page.getByTestId('add-exercise').click();
      await page.getByTestId('exercise-search').fill('Bench Press');
      await page.getByTestId('exercise-option-bench_press').click();
      await page.getByTestId('set-0-0-weight').fill('50');
      await page.getByTestId('set-0-0-reps').fill('5');
      await page.getByTestId('set-0-0-complete').click();
      await page.getByTestId('rest-skip').click();
      await page.getByTestId('finish-workout').click();
      await expect(page).toHaveURL(/\/summary/);
      await page.getByTestId('summary-back').click();
      await page.getByTestId('tab-today').click();
    });

    await test.step('all done: bonus earned, celebration shows', async () => {
      await expect(page.getByTestId('quest-log_workout')).toContainText(`Done +${TUNING.points.quest}`);
      await expect(page.getByTestId('today-bonus')).toHaveText(`All done bonus +${TUNING.points.allQuestsBonus} earned`);
      await expect(page.getByTestId('today-celebration')).toBeVisible();
      await page.screenshot({ path: 'artifacts/M4/today-all-done.png', fullPage: true });
    });

    const balance = Number(await page.getByTestId('today-balance').textContent());

    await test.step('Points history: one +25 line today; its sum is the shown balance', async () => {
      await page.getByTestId('tab-profile').click();
      const bonus = `${date(3)} All of today's quests +${TUNING.points.allQuestsBonus}`;
      await expect.poll(async () => (await ledgerLines(page)).filter((l) => l === bonus).length).toBe(1);
      const lines = await ledgerLines(page);
      // The seeded past day is in the ledger too, so the sum is not just today's lines.
      expect(lines.filter((l) => l.startsWith(date(1))).length).toBeGreaterThan(0);
      const sum = lines.reduce((acc, l) => acc + Number(l.slice(l.lastIndexOf(' ') + 1)), 0);
      expect(Number.isFinite(balance) && balance > 0).toBe(true);
      expect(sum).toBe(balance);
      await page.screenshot({ path: 'artifacts/M4/points-history-all-done.png', fullPage: true });
    });
  });
});

test('M4 Start workout lands in Log with a session open', async ({ page }) => {
  await page.clock.install({ time: june(1) });
  await page.goto('/');
  await expect(page.getByTestId('start-workout')).toHaveText('Start workout');
  await page.getByTestId('start-workout').click();

  await expect(page).toHaveURL(/\/workout$/);
  await expect(page.getByTestId('screen-title-workout')).toBeVisible();
  await expect(page.getByTestId('workout-none')).toHaveCount(0);
  await expect(page.getByTestId('workout-empty')).toBeVisible();
  await expect(page.getByTestId('add-exercise')).toBeVisible();
  await expect(page.getByTestId('finish-workout')).toBeVisible();
  await page.screenshot({ path: 'artifacts/M4/start-workout-session.png', fullPage: true });
});

// Streak: Mon 06-01 and Tue 06-02 counted (3 of 3 quests each, +55 a day = 110 earned), then
// nothing is done on Wed 06-03, Thu 06-04, Fri 06-05 (Wed and Fri are training days).
const COUNTED_DAYS: DomainEvent[] = [
  questSet(1, ['water_2l', 'gym_meme', 'make_bed']),
  tap(1, 'water_2l'),
  tap(1, 'gym_meme'),
  tap(1, 'make_bed'),
  questSet(2, ['water_2l', 'sleep_7h', 'eat_vegetable']),
  tap(2, 'water_2l'),
  tap(2, 'sleep_7h'),
  tap(2, 'eat_vegetable'),
];
const MAX = TUNING.freezes.maxHeld;

test.describe('M4 streak, no freeze', () => {
  test.use({
    seed: { [STORAGE_KEYS.installDate]: date(1), [STORAGE_KEYS.events]: COUNTED_DAYS },
    seedRendered: { testId: 'today-streak', text: '2' },
  });

  test('3 missed days with no freeze -> streak 0', async ({ page }) => {
    expect(TUNING.freezes.starting).toBe(0); // "no freeze" relies on starting with none
    await page.clock.install({ time: june(2) });
    await page.goto('/');
    await expect(page.getByTestId('today-freezes')).toHaveText(`0 / ${MAX}`);
    await page.screenshot({ path: 'artifacts/M4/streak-no-freeze-before.png', fullPage: true });

    // Wed: open day, nothing done yet: not missed, streak unchanged.
    await moveClock(page, june(3, 9));
    await expect(page.getByTestId('today-streak')).toHaveText('2');

    // Sat: Wed, Thu, Fri all missed, no freeze.
    await moveClock(page, june(6, 9));
    await expect(page.getByTestId('today-streak')).toHaveText('0');
    await expect(page.getByTestId('today-freezes')).toHaveText(`0 / ${MAX}`);
    await page.screenshot({ path: 'artifacts/M4/streak-no-freeze-after.png', fullPage: true });
  });
});

test.describe('M4 streak, one freeze held', () => {
  // Earned points (110 on 06-01..02), then a freeze_bought on 06-02: one freeze held.
  test.use({
    seed: {
      [STORAGE_KEYS.installDate]: date(1),
      [STORAGE_KEYS.events]: [...COUNTED_DAYS, { type: 'freeze_bought', date: date(2) }],
    },
    seedRendered: { testId: 'today-freezes', text: `1 / ${MAX}` },
  });

  test('the freeze is used on the first missed day and the streak holds for that day', async ({ page }) => {
    expect(2 * (3 * TUNING.points.quest + TUNING.points.allQuestsBonus)).toBeGreaterThanOrEqual(TUNING.freezes.price);
    await page.clock.install({ time: june(2) });
    await page.goto('/');
    await expect(page.getByTestId('today-streak')).toHaveText('2');
    await expect(page.getByTestId('today-balance')).toHaveText(
      String(2 * (3 * TUNING.points.quest + TUNING.points.allQuestsBonus) - TUNING.freezes.price),
    );
    await page.screenshot({ path: 'artifacts/M4/streak-freeze-held.png', fullPage: true });

    // Wed: open day, freeze still held.
    await moveClock(page, june(3, 9));
    await expect(page.getByTestId('today-streak')).toHaveText('2');
    await expect(page.getByTestId('today-freezes')).toHaveText(`1 / ${MAX}`);

    // Thu: Wed was missed and covered: freeze used, streak holds at 2.
    await moveClock(page, june(4, 9));
    await expect(page.getByTestId('today-freezes')).toHaveText(`0 / ${MAX}`);
    await expect(page.getByTestId('today-streak')).toHaveText('2');
    await page.screenshot({ path: 'artifacts/M4/streak-freeze-used.png', fullPage: true });

    // Sat: Thu and Fri missed with no freeze left: streak resets.
    await moveClock(page, june(6, 9));
    await expect(page.getByTestId('today-streak')).toHaveText('0');
    await expect(page.getByTestId('today-freezes')).toHaveText(`0 / ${MAX}`);
  });
});

test.describe('M4 swole level after the M1 scenario 3-missed-day stretch', () => {
  // The scenario's own events, unchanged (all 30 days, including its freeze_bought on day 18).
  const { events, initialState } = loadScenario();
  // The scenario expects swole level 0 right after its stretch (days 13-15): its test
  // "swole level is 0 right after the 3-missed-day stretch (day 15)".
  const EXPECTED_AFTER_STRETCH = 0;
  const STRETCH_END = 15;
  const BEFORE_STRETCH = 12;
  // Day 12's level comes from the scenario itself, not from replay(): scenario.test.ts asserts no
  // swole level for day 12, but its day-12 comment states "S=4 X=8 L=2" (R14: level = how many
  // thresholds [3, 7, 14, 21] XP 8 reaches = 2). The test checks that comment is in the source.
  const DAY12_COMMENT = '// D = 30 + 30 + 25 = 85. B = 905 + 85 = 990. counted. S=4 X=8 L=2.';
  const DAY12_XP = 8;
  const EXPECTED_BEFORE_STRETCH = 2;
  // The app draws levels 0..4 as companion sizes 1..5 (companionLevel: level + 1).
  const shown = (level: number) => `Swole level ${level + 1} of ${TUNING.swole.thresholds.length + 1}`;

  test.use({
    seed: { [STORAGE_KEYS.installDate]: initialState.startDate, [STORAGE_KEYS.events]: events },
    seedRendered: { testId: 'companion-swole-level', text: shown(EXPECTED_BEFORE_STRETCH) },
  });

  test('replaying the scenario up to its stretch shows the level the scenario expects', async ({ page }) => {
    expect(scenarioSource()).toContain(`expect(at(${STRETCH_END}).swoleLevel).toBe(${EXPECTED_AFTER_STRETCH});`);
    expect(events.some((e) => e.type === 'freeze_bought')).toBe(true);
    expect(initialState.startDate).toBe(date(1));
    expect(scenarioSource()).toContain(DAY12_COMMENT);
    expect(TUNING.swole.thresholds.filter((t) => DAY12_XP >= t).length).toBe(EXPECTED_BEFORE_STRETCH);
    // The stretch must lower the level, or this test could not tell a replay from no replay.
    expect(EXPECTED_BEFORE_STRETCH).toBeGreaterThan(EXPECTED_AFTER_STRETCH);

    await page.clock.install({ time: june(BEFORE_STRETCH) });
    await page.goto('/companion');
    await expect(page.getByTestId('companion-swole-level')).toHaveText(shown(EXPECTED_BEFORE_STRETCH));
    await page.screenshot({ path: 'artifacts/M4/scenario-day12-companion.png', fullPage: true });

    await moveClock(page, june(STRETCH_END, 20));
    await expect(page.getByTestId('companion-swole-level')).toHaveText(shown(EXPECTED_AFTER_STRETCH));
    await page.screenshot({ path: 'artifacts/M4/scenario-day15-companion.png', fullPage: true });

    await page.getByTestId('companion-back').click();
    await expect(page.getByTestId('companion-panel')).toContainText(shown(EXPECTED_AFTER_STRETCH));
    await expect(page.getByTestId('today-streak')).toHaveText('0');
    await page.screenshot({ path: 'artifacts/M4/scenario-day15-today.png', fullPage: true });
  });
});
