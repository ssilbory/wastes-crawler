import { expect, test, type Page } from '@playwright/test';
import { createRng } from '../src/rules/rng.ts';
import { beginWith } from './inventory.ts';
import { largeText } from './settings.ts';

// Presentation F8a: on an upright phone the newest log line shows over the orders.
// The seed is of a fight that outlasts the three orders given: chance could end it sooner.
const FOES = `
  save.rng = ${JSON.stringify(createRng('latest-6').state())};
  save.encounter = { enemies: [['barrow-rat', 'barrow-rat'], ['gnawing-dead']], nature: 'hostile',
    reaction: 'expected', parleyed: false, captive: null, offer: null, quest: null, hostile: true,
    spotted: true, text: 'The dead bar the way.' };`;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const line = (page: Page) => page.locator('.latest-result');
const newest = (page: Page) => page.getByRole('log').getByRole('listitem').first();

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
      await expect(line(page)).toHaveText((await newest(page).textContent()) ?? '');
      seen.add((await line(page).textContent()) ?? '');
      await orders.evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await expect(line(page)).toBeInViewport({ ratio: 1 });
      const menu = await button(page, 'Menu').boundingBox();
      const left = await line(page).evaluate((el) => el.getBoundingClientRect().left);
      expect(left).toBeGreaterThanOrEqual((menu?.x ?? 0) + (menu?.width ?? 0));
      // Whole, in a few lines, with the orders still on the screen under it.
      const box = await line(page).evaluate((el) => ({
        cut: el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight,
        height: el.clientHeight,
      }));
      expect(box.cut).toBe(false);
      expect(box.height).toBeLessThan(80);
      await expect(orders.getByRole('button').nth(1)).toBeInViewport({ ratio: 1 });
    }
    expect(seen.size).toBeGreaterThan(1);
    // The log itself is read out, so the line is not.
    await expect(line(page)).toHaveAttribute('aria-hidden', 'true');
  });

test('shows the line on an upright phone alone', async ({ page }) => {
  for (const [width, height] of [
    [1280, 720],
    [667, 375],
  ] as const) {
    await page.setViewportSize({ width, height });
    if (width === 1280) {
      await beginWith(page, FOES);
      await button(page, 'Fight').click();
    }
    await expect(page.getByRole('region', { name: 'Commands' })).toBeVisible();
    await expect(line(page)).toBeHidden();
  }
});
