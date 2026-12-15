import { expect, test, type Page } from '@playwright/test';
import { ROSTER } from './chrome-wastes-world.ts';

async function rollOut(page: Page, seed = 'road-1') {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await page.goto('/#/chrome/wastes/seed/' + seed);
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
}

async function drive(page: Page, key: string, button = 'Drive today only') {
  await page.locator(`[data-hex="${key}"]`).click();
  await page.getByRole('button', { name: button }).click();
  await page.mouse.move(0, 0);
}

test('drives through the highway bends, raises dust and marks the stop on a phone', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await rollOut(page);
  await drive(page, '6,12');
  const motion = page.locator('.drive-motion');
  await expect(motion).toHaveAttribute('data-stop', '6,12');
  const rig = page.locator('.drive-rig');
  const start = await rig.boundingBox();
  const saved = () => page.evaluate(() => localStorage.getItem('wastes-crawler.chrome.world'));
  const after = await saved();
  expect(JSON.parse(after as string).position).toEqual({ col: 6, row: 12 });
  await page.clock.runFor(400);
  const middle = await rig.boundingBox();
  await expect(motion.locator('.drive-dust').first()).toBeVisible();
  const remaining = Number(
    await motion.locator('.drive-progress').getAttribute('stroke-dashoffset'),
  );
  expect(remaining).toBeGreaterThan(0.4);
  expect(remaining).toBeLessThan(0.6);
  const map = page.locator('.wastes-map');
  await expect(map).toHaveScreenshot('driving-phone.png');
  await page.clock.runFor(440);
  await expect(motion.locator('.drive-stop')).toBeVisible();
  const stop = await rig.boundingBox();
  if (!start || !middle || !stop) throw new Error('Missing rig on the road');
  expect(start.x).toBeLessThan(middle.x);
  expect(middle.x).toBeLessThan(stop.x);
  await map.screenshot({ path: testInfo.outputPath('stopped.png') });
  await page.clock.runFor(340);
  await expect(motion).toHaveCount(0);
  await expect(page.locator('[data-mark="6,12"] .chart-rig')).toBeInViewport();
  expect(await saved()).toBe(after);
});

test('hands the screen to an encounter without replaying the drive afterwards', async ({
  page,
}) => {
  await rollOut(page, 'rig-286');
  await drive(page, '10,12');
  const chase = page.getByRole('region', { name: 'Chase' });
  await expect(chase).toBeVisible();
  await page.getByRole('group', { name: 'Encounter' }).getByRole('button', { name: 'Run' }).click();
  await chase.getByRole('button', { name: 'Drive on' }).click();
  await expect(page.locator('[data-mark] .chart-rig')).toBeVisible();
  await expect(page.locator('.drive-motion')).toHaveCount(0);
});

test('ends a day at the actual stop and cancels playback on the next pick', async ({ page }) => {
  await rollOut(page, 'town-3');
  await drive(page, '14,12');
  const motion = page.locator('.drive-motion');
  await expect(motion).toHaveAttribute('data-stop', '10,12');
  await expect(page.locator('.hex.destination')).toHaveAttribute('data-hex', '14,12');
  await page.clock.runFor(210);
  await page.locator('[data-hex="9,12"]').click();
  await expect(motion).toHaveCount(0);
  await expect(page.locator('[data-mark="10,12"] .chart-rig')).toBeVisible();
  await page.getByRole('button', { name: 'Drive today only' }).click();
  await expect(page.getByRole('alert')).toContainText('day is spent');
  await expect(motion).toHaveCount(0);
});

test('caps overnight trips and skips playback with reduced motion', async ({ page }) => {
  await rollOut(page, 'town-3');
  await drive(page, '14,12', 'Travel there');
  await expect(page.locator('.drive-motion')).toHaveAttribute('data-stop', '14,12');
  await page.clock.runFor(1550);
  await expect(page.locator('.drive-motion')).toHaveCount(0);
  await expect(page.locator('[data-mark="14,12"] .chart-rig')).toBeInViewport();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await drive(page, '13,12');
  await expect(page.locator('[data-mark="13,12"] .chart-rig')).toBeVisible();
  await expect(page.locator('.drive-motion')).toHaveCount(0);
});
