import { expect, test } from '@playwright/test';

const tabs = [
  { name: 'today', title: 'Today', path: '/' },
  { name: 'log', title: 'Log', path: '/log' },
  { name: 'shop', title: 'Shop', path: '/shop' },
  { name: 'profile', title: 'Profile', path: '/profile' },
] as const;

test('each tab opens from the tab bar and shows its title', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('screen-title-today')).toHaveText('Today');

  for (const tab of tabs) {
    await page.getByTestId(`tab-${tab.name}`).click();
    await expect(page).toHaveURL(new RegExp(`${tab.path === '/' ? '/$' : tab.path}$`));
    const title = page.getByTestId(`screen-title-${tab.name}`);
    await expect(title).toBeVisible();
    await expect(title).toHaveText(tab.title);
    await page.screenshot({ path: `artifacts/M0/tab-${tab.name}.png`, fullPage: true });
  }
});

for (const tab of tabs) {
  test(`direct URL ${tab.path} shows the ${tab.name} title`, async ({ page }) => {
    await page.goto(tab.path);
    const title = page.getByTestId(`screen-title-${tab.name}`);
    await expect(title).toBeVisible();
    await expect(title).toHaveText(tab.title);
  });
}
