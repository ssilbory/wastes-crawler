import { expect, test, type Page } from '@playwright/test';
import { ROSTER } from './chrome-wastes-world.ts';

async function openMap(page: Page, seed = 'road-1') {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/wastes/seed/' + seed);
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await expect(page.locator('[data-mark="2,12"] .chart-rig')).toBeInViewport();
}

test('keeps the rig, the highway and the selected route legible on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await openMap(page);
  await page.locator('[data-hex="6,12"]').click();
  await page.mouse.move(0, 0);
  await expect(page.locator('.hex.destination.fog')).toHaveAttribute('data-hex', '6,12');
  await expect(page.locator('.wastes-map')).toHaveScreenshot('gate-nine-route.png');
  await page.getByRole('button', { name: 'Drive today only' }).click();
  await expect(page.locator('[data-mark="6,12"] .chart-rig')).toBeVisible();
  await expect(page.locator('[data-mark="2,12"] .chart-name')).toHaveText('Gate Nine');
  await page.getByRole('button', { name: 'Legend' }).click();
  await expect(page.getByRole('dialog', { name: 'Legend' })).toContainText(
    'The City Wall (impassable)',
  );
});

test('shows explored terrain and landmarks while retaining keyboard navigation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 970, height: 900 });
  await openMap(page);
  await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const w = JSON.parse(localStorage.getItem(key) as string);
    w.explored[w.map] = Array.from({ length: 16 * 9 }, (_, i) =>
      [i % 16, 6 + Math.floor(i / 16)].join(','),
    );
    w.position = { col: 11, row: 6 };
    w.quests = { 'transit-records': { status: 'active', step: 0, acceptedDay: 1 } };
    localStorage.setItem(key, JSON.stringify(w));
  });
  await page.reload();
  await expect(page.locator('.chart-name')).toHaveText([
    'Old Transit Hub',
    'Gate Nine',
    'Rustwater',
  ]);
  const rig = await page.locator('.chart-rig').boundingBox();
  await expect(page.locator('[data-hex="12,7"]')).toHaveClass(/quest/);
  const name = await page.locator('[data-mark="12,7"] .chart-name').boundingBox();
  if (!rig || !name) throw new Error('Expected both the rig and the Old Transit Hub label');
  expect(rig.y + rig.height).toBeLessThan(name.y);
  await page.locator('[data-hex="11,6"]').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(page.locator('.hex.destination')).toHaveAttribute('data-hex', '12,6');
  await page.locator('[data-hex="12,6"]').blur();
  await page.mouse.move(0, 0);
  await expect(page.locator('.wastes-map')).toHaveScreenshot('city-edge.png');

  await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const w = JSON.parse(localStorage.getItem(key) as string);
    w.day = 2;
    w.steps = 8;
    localStorage.setItem(key, JSON.stringify(w));
  });
  await page.reload();
  await expect(page.locator('.wc-lamps:visible')).toHaveCount(2);
  await expect(page.locator('[data-mark="12,7"] .wc-halo')).toHaveCount(0);
  await expect(page.locator('.wastes-map')).toHaveScreenshot('storm-night.png');
});

test('follows the driving day and keeps the weather still with reduced motion', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openMap(page, 'town-3');
  const map = page.locator('.wastes-exploration .world-left');
  const lights = map.locator('.wc-halo:visible');
  await expect(map).toHaveAttribute('data-light', 'morning');
  await expect(map.locator('.wc-storm')).toHaveCount(0);
  for (const [col, phase, lit] of [
    [6, 'midday', 0],
    [8, 'dusk', 1],
    [10, 'night', 1],
  ] as const) {
    await page.locator(`[data-hex="${col},12"]`).click();
    await page.getByRole('button', { name: 'Drive today only' }).click();
    await expect(map).toHaveAttribute('data-light', phase);
    await expect(lights).toHaveCount(lit);
    await page.mouse.move(0, 0);
    await page.locator('.wastes-map').screenshot({ path: testInfo.outputPath(phase + '.png') });
  }
  await page.locator('[data-hex="11,12"]').click();
  await page.getByRole('button', { name: 'Travel there' }).click();
  await expect(map.locator('[data-mark="11,12"] .chart-rig')).toBeVisible();
  await expect(map).toHaveAttribute('data-light', 'morning');
  await expect(lights).toHaveCount(0);
  await expect(map.locator('.wc-storm')).toBeVisible();
  await page.locator('.wastes-map').screenshot({ path: testInfo.outputPath('storm.png') });
  const animations = () =>
    map
      .locator('.wc-storm, .wc-dust')
      .evaluateAll((els) => els.map((el) => el.getAnimations().length));
  expect(await animations()).toEqual([0, 0]);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(animations).toEqual([1, 1]);
});

test('draws the Dead Suburbs and Deep Wastes in wide vector mode', async ({ page }, testInfo) => {
  await openMap(page);
  for (const [map, glyphs] of [
    ['dead-suburbs', 'Spsh'],
    ['deep-wastes', 'daub'],
  ] as const) {
    await page.evaluate((id) => {
      const key = 'wastes-crawler.chrome.world';
      const w = JSON.parse(localStorage.getItem(key) as string);
      w.map = id;
      w.explored[id] = Array.from({ length: 32 * 24 }, (_, i) =>
        [i % 32, Math.floor(i / 32)].join(','),
      );
      w.position = { col: 0, row: 12 };
      localStorage.setItem(key, JSON.stringify(w));
      localStorage.setItem(
        'wastes-crawler.settings',
        JSON.stringify({
          version: 1,
          keys: {},
          sound: { on: false, volume: 0 },
          combatSpeed: 'normal',
          textSize: 'normal',
          graphics: 'vector',
          wideOverlandMaps: true,
        }),
      );
    }, map);
    await page.reload();
    await expect(
      page.locator('.hex-map:not(.pixel) [data-mark="0,12"] .chart-rig'),
    ).toBeInViewport();
    for (const glyph of glyphs) {
      await expect(page.locator(`.chart-land use[href^="#wc-${glyph}"]`).first()).toBeVisible();
    }
    await page.locator('.wastes-map').screenshot({ path: testInfo.outputPath(map + '.png') });
  }
});
