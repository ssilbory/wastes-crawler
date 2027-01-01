import { expect, test, type Locator } from '@playwright/test';
import { openTab } from './campaign-saves.ts';
import { pickRow } from './rows.ts';

const pixels = (canvas: Locator) => canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL());

test('keeps faces consistent across the crew strip, gear changes and a reload', async ({
  page,
}) => {
  await page.goto('/#/chrome/wastes');
  await page
    .getByRole('region', { name: 'Slot 1' })
    .getByRole('button', { name: 'New game' })
    .click();
  await page.getByRole('button', { name: 'Use the starter crew' }).click();
  await page.getByRole('button', { name: 'Roll out' }).click();
  const crew = page.getByRole('region', { name: 'Crew', exact: true });
  const cards = crew.locator('canvas');
  await expect(cards).toHaveCount(6);
  await expect(crew).toHaveScreenshot('crew-desktop.png');
  const original = await pixels(cards.first());
  const open = page.getByRole('button', { name: "Open Mara Vale's character sheet" });
  const heading = page.locator('.operator-heading');
  const portrait = heading.locator('canvas');
  await open.click();
  expect(await pixels(portrait)).toBe(original);
  await expect(heading).toHaveScreenshot('mara-desktop.png');
  const sheet = page.getByRole('dialog', { name: 'Characters' });
  await openTab(page, 'Gear', sheet);
  await pickRow(page, /Street Leathers · Worn/, sheet);
  await page.getByRole('button', { name: /Take off Street Leathers/i }).click();
  await openTab(page, 'Sheet', sheet);
  const changed = await pixels(portrait);
  expect(changed).not.toBe(original);
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  expect(await pixels(cards.first())).toBe(changed);
  await page.reload();
  expect(await pixels(cards.first())).toBe(changed);
  await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const world = JSON.parse(localStorage.getItem(key) as string);
    world.crew[0].hp = 1;
    // Six cards don't fit a 320-pixel strip; four do.
    world.crew = world.crew.slice(0, 4);
    localStorage.setItem(key, JSON.stringify(world));
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.reload();
  expect(await pixels(cards.first())).not.toBe(changed);
  await expect(crew).toHaveScreenshot('crew-phone.png');
  await open.click();
  await expect(heading).toHaveScreenshot('mara-phone.png');
  expect(await pixels(portrait)).toBe(await pixels(cards.first()));
});
