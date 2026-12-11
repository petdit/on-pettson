import { expect, test } from './fixtures';

// M3 template create/edit, end to end: create a template, it survives a reload, shows on Log home
// beside the built-ins, starts like a built-in, and edits in place.

test.use({ timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone });

const MONDAY = new Date(2026, 5, 1, 18, 0); // 2026-06-01

test('M3 templates: create, reload, start, edit', async ({ page }) => {
  await page.clock.install({ time: MONDAY });
  await page.goto('/log');
  await expect(page.getByTestId('my-templates-empty')).toBeVisible();

  await test.step('Create "Arm farm": curls (4 sets) then pushdowns (2 sets)', async () => {
    await page.getByTestId('new-template').click();
    await expect(page).toHaveURL(/\/template-editor/);
    await page.getByTestId('template-save').click();
    await expect(page.getByTestId('template-error-name_empty')).toBeVisible();
    await expect(page.getByTestId('template-error-no_exercises')).toBeVisible();

    await page.getByTestId('template-name').fill('Arm farm');
    await page.getByTestId('template-add-exercise').click();
    await page.getByTestId('exercise-search').fill('pushdown');
    await page.getByTestId('exercise-option-tricep_pushdown').click();
    await page.getByTestId('template-add-exercise').click();
    await page.getByTestId('exercise-option-barbell_curl').click();
    await page.getByTestId('template-ex-1-up').click();
    await expect(page.getByTestId('template-ex-0-name')).toHaveText('Barbell Curl');
    await page.getByTestId('template-ex-0-sets-inc').click();
    await page.getByTestId('template-ex-1-sets-dec').click();
    await expect(page.getByTestId('template-ex-0-sets')).toHaveText('4 sets');
    await expect(page.getByTestId('template-ex-1-sets')).toHaveText('2 sets');
    await page.getByTestId('template-save').click();
    await expect(page).toHaveURL(/\/log$/);
  });

  await test.step('After a reload it is on Log home beside the built-ins', async () => {
    await page.reload();
    await expect(page.getByTestId('my-template-0')).toContainText('Arm farm');
    await expect(page.getByTestId('my-template-0')).toContainText('2 exercises');
    await expect(page.getByTestId('template-ppl')).toBeVisible();
    await page.screenshot({ path: 'artifacts/M3/templates-log-home.png', fullPage: true });
  });

  await test.step('Starting it opens a workout with its exercises and set rows', async () => {
    await page.getByTestId('my-template-0').click();
    await expect(page).toHaveURL(/\/workout$/);
    await expect(page.getByTestId('screen-title-workout')).toHaveText('Arm farm');
    await expect(page.getByTestId('exercise-0-name')).toHaveText('Barbell Curl');
    await expect(page.getByTestId('exercise-1-name')).toHaveText('Tricep Pushdown');
    await expect(page.getByTestId(/^set-0-\d+-weight$/)).toHaveCount(4);
    await expect(page.getByTestId(/^set-1-\d+-weight$/)).toHaveCount(2);
  });

  await test.step('Edit: rename and drop the pushdowns; the change survives a reload', async () => {
    await page.goto('/log');
    await page.getByTestId('discard-workout').click();
    await page.getByTestId('discard-confirm').click();
    await page.getByTestId('my-template-edit-0').click();
    await expect(page).toHaveURL(/\/template-editor/);
    await expect(page.getByTestId('template-name')).toHaveValue('Arm farm');
    await page.getByTestId('template-name').fill('Gun show');
    await page.getByTestId('template-ex-1-remove').click();
    await expect(page.getByTestId(/^template-ex-\d+-name$/)).toHaveCount(1);
    await page.screenshot({ path: 'artifacts/M3/template-editor.png', fullPage: true });
    await page.getByTestId('template-save').click();
    await expect(page).toHaveURL(/\/log$/);

    await page.reload();
    await expect(page.getByTestId('my-template-0')).toContainText('Gun show');
    await expect(page.getByTestId('my-template-0')).toContainText('1 exercise');
    await expect(page.getByTestId('my-template-1')).toHaveCount(0);
  });
});
