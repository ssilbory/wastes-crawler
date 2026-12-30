import { expect, test } from '@playwright/test';
import { hereAction, ROSTER } from './chrome-wastes-world.ts';

// Town services sit beside the page or in a tab by the window's shape, and move as it turns.
test('keeps the fuel filled in for as the window turns in town', async ({ page }) => {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  for (const hex of ['3,12', '2,12']) {
    await page.locator(`[data-hex="${hex}"]`).click();
    await page.getByRole('button', { name: 'Travel there' }).click();
  }
  await hereAction(page, 'Visit Gate Nine');
  const fuel = page.getByRole('group', { name: 'Fuel', exact: true });
  await fuel.getByRole('combobox', { name: 'Pay in' }).selectOption('credits');
  await fuel.getByRole('spinbutton', { name: 'Fuel units' }).fill('0.5');
  const beside = page.locator('.wastes-page > .wastes-page-side');
  for (const [width, height, sides] of [
    [390, 680, 0],
    [844, 390, 0],
    [1280, 720, 1],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(beside).toHaveCount(sides);
    await expect(fuel.getByRole('combobox', { name: 'Pay in' })).toHaveValue('credits');
    await expect(fuel.getByRole('spinbutton', { name: 'Fuel units' })).toHaveValue('0.5');
  }
});
