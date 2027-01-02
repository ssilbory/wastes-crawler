import { expect, test, type Page } from '@playwright/test';
import { createRng } from '../src/rules/rng.ts';
import { logLines } from './fight-orders.ts';
import { beginWith } from './inventory.ts';
import { largeText } from './settings.ts';

// Presentation F8a: on a phone, whose log is behind a button, the newest line shows over the orders.
// The seed is of a fight that outlasts the three orders given: chance could end it sooner.
const FOES = `
  save.rng = ${JSON.stringify(createRng('latest-6').state())};
  save.encounter = { enemies: [['barrow-rat', 'barrow-rat'], ['gnawing-dead']], nature: 'hostile',
    reaction: 'expected', parleyed: false, captive: null, offer: null, quest: null, hostile: true,
    spotted: true, text: 'The dead bar the way.' };`;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const line = (page: Page) => page.locator('.latest-result');

for (const big of [false, true])
  test(`shows each order's result over the orders on a phone, ${big ? 'large' : 'normal'} text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    if (big) await largeText(page);
    await beginWith(page, FOES);
    await button(page, 'Fight').click();
    const orders = page.getByRole('region', { name: 'Commands' });
    const seen = new Set<string>();
    for (let turn = 0; turn < 3; turn += 1) {
      await orders.getByRole('button', { name: /^Default/ }).click();
      const [newest] = await logLines(page);
      await expect(line(page)).toHaveText(newest ?? '');
      seen.add((await line(page).textContent()) ?? '');
      await expect(line(page)).toBeInViewport({ ratio: 1 });
      // Whole, in two lines, with the orders still on the screen under it.
      const box = await line(page).evaluate((el) => ({
        cut: el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight,
        height: el.clientHeight,
      }));
      expect(box.cut).toBe(false);
      expect(box.height).toBeLessThan(40);
      await expect(orders.getByRole('button').nth(1)).toBeInViewport({ ratio: 1 });
    }
    expect(seen.size).toBeGreaterThan(1);
    // A screen reader hears every line of the turn instead.
    await expect(line(page)).toHaveAttribute('aria-hidden', 'true');
    await expect(page.getByRole('log', { name: 'Latest in the fight' })).toHaveCount(1);
  });

test('shows the line on a phone either way up, and not beside the log', async ({ page }) => {
  for (const [width, height, shows] of [
    [1280, 720, false],
    [667, 375, true],
    [320, 568, true],
  ] as const) {
    await page.setViewportSize({ width, height });
    if (width === 1280) {
      await beginWith(page, FOES);
      await button(page, 'Fight').click();
    }
    await expect(page.getByRole('region', { name: 'Commands' })).toBeVisible();
    await expect(line(page)).toBeVisible({ visible: shows });
    await expect(page.getByRole('region', { name: 'Battle log' })).toBeVisible({ visible: !shows });
  }
});
