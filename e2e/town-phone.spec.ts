import { expect, test, type Page } from '@playwright/test';
import { beginWith } from './inventory.ts';
import { largeText } from './settings.ts';
import { expectNoScroll } from './no-scroll.ts';
import { BESIEGED } from './no-scroll-town.ts';
import { pickRow } from './rows.ts';
import { goTo, openTown } from './town-tabs.ts';
import { turnToControl } from './windows.ts';

// Presentation F8a: what a phone keeps on the screen in town, the bar and the shop's answer.
test.use({ hasTouch: true, isMobile: true });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

// A phone's bar has only the town's name, purse, loot and way out, held either way.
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
  test(`keeps only the essentials in town's bar at ${width}x${height}, ${big ? 'large' : 'normal'} text`, async ({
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
    // The Town tab opens first, with the picture and then the party.
    const front = page.getByRole('region', { name: 'About the town' });
    await expect(openTown(page)).toBeInViewport({ ratio: 1 });
    await expect(banner).toBeInViewport({ ratio: 1 });
    await turnToControl(front, party.getByRole('listitem').last());
    await expect(party.getByRole('listitem').last()).toBeInViewport({ ratio: 1 });
    await goTo(page, 'Shop', 'Buy');
    await expect(banner).toBeHidden();
    await expect(party).toHaveCount(0);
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
    const tall = await bar.evaluate((el) => el.getBoundingClientRect().height);
    expect(tall).toBeLessThan(height * 0.3);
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
    await goTo(page, 'Shop', 'Buy');
    const stock = page.getByRole('region', { name: 'Buy', exact: true });
    await pickRow(page, /^Torch · /, stock);
    await page.getByRole('spinbutton', { name: 'How many', exact: true }).fill('999');
    await button(page, 'Buy').click();
    const answer = page.locator('.town-message');
    await expect(answer).toHaveText('Only 2 of 999: That costs 0.2 crowns.');
    await expect(answer).toBeInViewport({ ratio: 1 });
    // It stays in sight, clear of everything else, whatever row or page is turned to.
    await stock.getByRole('button', { name: 'Back to the list' }).click();
    for (const way of ['Prev', 'Prev', 'Next']) {
      await stock.getByRole('button', { name: way, exact: true }).click();
      await expect(answer).toBeInViewport({ ratio: 1 });
      await expectNoScroll(page, `the answer after ${way}`);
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
    await turnToControl(page.getByRole('region', { name: 'About the town' }), news);
    await expect(news).toBeInViewport({ ratio: 1 });
    // The bar holds only what fits across it.
    const bar = page.locator('.bar-status');
    expect(await bar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    await expect(openTown(page)).toBeInViewport({ ratio: 1 });
  });

test('opens on the warnings each time the party comes to a town, not as it looks at its own things', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await beginWith(page, BESIEGED);
  const warnings = [/^Besieged: /, /^Held by /];
  const shop = page.getByRole('region', { name: 'Buy', exact: true });
  const arrive = async () => {
    await button(page, 'Visit Lanternfall').click();
    for (const text of warnings) await expect(page.getByText(text)).toBeInViewport({ ratio: 1 });
  };
  await arrive();
  await goTo(page, 'Shop', 'Buy');
  await button(page, 'Back to the map').click();
  await arrive();
  // Its own screens are a look aside, not a way out.
  await goTo(page, 'Shop', 'Buy');
  await button(page, 'Menu').click();
  await page.getByRole('button', { name: 'Inventory', exact: true }).last().click();
  await expect(page.getByRole('region', { name: 'Inventory' })).toBeVisible();
  await button(page, 'Back to town').click();
  await expect(shop).toBeVisible();
  // Nor is a turn of the phone.
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(shop).toBeVisible();
});

test.describe('with a mouse', () => {
  test('comes back to the same tab where the bar has the warnings', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await beginWith(page, BESIEGED);
    await button(page, 'Visit Lanternfall').click();
    await goTo(page, 'Shop', 'Buy');
    await button(page, 'Back to the map').click();
    await button(page, 'Visit Lanternfall').click();
    await expect(page.getByRole('region', { name: 'Buy', exact: true })).toBeVisible();
    await expect(page.locator('.world-bar').getByText(/^Held by /)).toBeInViewport({ ratio: 1 });
  });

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
      for (const name of ['Characters', 'Formation', 'Inventory', 'Back to the map'])
        await expect(bar.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
      // Its picture and party are on the Town tab, which is there but for a tall window.
      const front = page.getByRole('region', { name: 'About the town' });
      await expect(front.locator('.town-panorama')).toBeInViewport({ ratio: 1 });
      await expect(front.getByRole('region', { name: 'Party' })).toBeVisible();
    });
});
