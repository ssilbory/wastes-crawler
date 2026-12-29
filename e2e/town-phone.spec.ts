import { expect, test, type Page } from '@playwright/test';
import { beginWith } from './inventory.ts';
import { largeText } from './settings.ts';

// Presentation F8a: what a phone keeps on the screen in town, the pinned bar and the shop's answer.
test.use({ hasTouch: true, isMobile: true });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

// A phone pins only the town's name, purse, loot and way out, held either way.
for (const [width, height, big] of [
  [320, 568, false],
  [320, 568, true],
  [390, 844, true],
  [667, 375, false],
  [667, 375, true],
  [568, 320, false],
  [568, 320, true],
  [844, 390, false],
  [844, 390, true],
] as const)
  test(`pins only the essentials in town at ${width}x${height}, ${big ? 'large' : 'normal'} text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    if (big) await largeText(page);
    await beginWith(page, 'save.purse = 1234.5; save.loot = [{ count: 12, sides: 6 }];');
    await button(page, 'Visit Rubblegate').click();
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
    const bar = page.locator('.world-bar');
    await expect(bar).toHaveClass(/slim-bar/);
    const banner = page.locator('.town-panorama');
    const party = page.getByRole('region', { name: 'Party' });
    await expect(banner).toBeInViewport({ ratio: 1 });
    await page.locator('.town').evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await expect(banner).not.toBeInViewport();
    await expect(party).not.toBeInViewport();
    const kept = [
      page.getByRole('heading', { name: 'Rubblegate' }),
      bar.getByText(/^Purse: /),
      bar.getByText(/^Loot: /),
      button(page, 'Back to the map'),
    ];
    for (const part of kept) {
      await expect(part).toBeInViewport({ ratio: 1 });
      // Nothing in it is cut off or under its neighbor.
      expect(
        await part.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const hit = (x: number, y: number) => el.contains(document.elementFromPoint(x, y));
          const [mid, across] = [r.top + r.height / 2, r.left + r.width / 2];
          return (
            el.scrollWidth <= el.clientWidth &&
            hit(r.left + 3, mid) &&
            hit(r.right - 3, mid) &&
            hit(across, r.top + 3) &&
            hit(across, r.bottom - 3)
          );
        }),
        String(part),
      ).toBe(true);
    }
    const pinned = await bar.evaluate((el) => el.getBoundingClientRect().height);
    expect(pinned).toBeLessThan(height * 0.3);
    await button(page, 'Back to the map').click();
    await expect(page.getByRole('group', { name: 'Overland map' })).toBeVisible();
  });

for (const [width, height] of [
  [320, 568],
  [844, 390],
] as const)
  test(`says at the shop why a purchase stopped short at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await beginWith(page, 'save.purse = 0.5;');
    await button(page, 'Visit Rubblegate').click();
    await page.getByRole('tab', { name: 'Shop', exact: true }).click();
    await page.getByRole('combobox', { name: 'Item' }).selectOption('torch');
    await page.getByRole('spinbutton', { name: 'How many', exact: true }).fill('999');
    await button(page, 'Buy').click();
    const answer = page.locator('.town-message');
    await expect(answer).toHaveText('Only 2 of 999: That costs 0.2 crowns.');
    await expect(answer).toBeInViewport({ ratio: 1 });
    // It stays at the window's foot however far the page has moved.
    for (const top of [0, 9999]) {
      await page.locator('.town').evaluate((el, y) => el.scrollTo(0, y), top);
      await expect(answer).toBeInViewport({ ratio: 1 });
      const foot = await answer.evaluate((el) => el.getBoundingClientRect().bottom);
      expect(foot).toBeGreaterThan(height - 12);
    }
  });

for (const [width, height] of [
  [667, 375],
  [568, 320],
  [844, 390],
] as const)
  test(`shows the town's news whole under a sideways bar at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await beginWith(page, '');
    await button(page, 'Visit Rubblegate').click();
    const news = page.getByText('Talus haggles: prices 10% lower, gear sells for 10% more');
    await expect(news).toBeInViewport({ ratio: 1 });
    // The bar holds only what fits across it.
    const bar = page.locator('.bar-status');
    expect(await bar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    await expect(page.getByRole('tab', { name: 'Quests' })).toBeInViewport({ ratio: 1 });
  });

test.describe('with a mouse', () => {
  test.use({ hasTouch: false, isMobile: false });

  for (const [width, height] of [
    [1280, 560],
    [844, 390],
  ] as const)
    test(`keeps the party's screens in the town's bar at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await beginWith(page, '');
      await button(page, 'Visit Rubblegate').click();
      const bar = page.locator('.world-bar');
      await expect(bar).not.toHaveClass(/slim-bar/);
      await expect(bar.locator('.town-panorama')).toBeInViewport({ ratio: 1 });
      await expect(bar.getByRole('region', { name: 'Party' })).toBeVisible();
      for (const name of ['Characters', 'Formation', 'Inventory', 'Back to the map'])
        await expect(bar.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
    });
});
