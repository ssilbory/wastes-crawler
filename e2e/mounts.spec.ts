import { expect, test, type Page } from '@playwright/test';
import { choice, loadButton, riderButton } from './mounts.ts';
import { closeWindow, inWindow, openWindow } from './windows.ts';
import { pickRow } from './rows.ts';
import { goTo } from './town-tabs.ts';

// Mounts (docs/rules-adaptation.md, Mounts): bought at the stable, ridden, and loaded in the shop;
// the rules behind them are covered by unit tests.
const starters = ['snag', 'grukk', 'fizzwick'].map((n) => `tools/sim/parties/starter/${n}.json`);

async function startInRubblegate(page: Page) {
  await page.goto('/#/arena');
  await page.getByLabel('Import character files').setInputFiles(starters);
  await expect(page.getByRole('region', { name: 'Roster' }).getByRole('listitem')).toHaveCount(3);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('link', { name: 'Overland' }).click();
  await expect(page.getByRole('heading', { name: 'Overland', level: 1 })).toBeVisible();
  await page.getByRole('combobox', { name: 'Front row, slot 1' }).selectOption({ label: 'Snag' });
  await page.getByRole('combobox', { name: 'Front row, slot 2' }).selectOption({ label: 'Grukk' });
  await page
    .getByRole('combobox', { name: 'Rear row, slot 1' })
    .selectOption({ label: 'Fizzwick' });
  await page.getByRole('textbox', { name: 'Seed (optional)' }).fill('mounts-e2e');
  await page.getByRole('button', { name: 'Start a new world' }).click();
  await page.getByRole('button', { name: 'Begin the journey' }).click();
  await page.getByRole('button', { name: 'Visit Rubblegate' }).click();
  await expect(page.getByRole('heading', { name: 'Rubblegate' })).toBeVisible();
}

test('buys a riding goat, puts Snag on it, and loads it', async ({ page }, testInfo) => {
  await startInRubblegate(page);
  await page.getByRole('tab', { name: 'Stable' }).click();
  const sale = page.getByRole('region', { name: 'Mounts for sale' });
  const goat = await pickRow(page, /^Riding Goat · /, sale);
  await goat.getByRole('button', { name: /^Buy/ }).click();
  const mounts = await openWindow(page, 'Mounts');
  await expect(mounts).toContainText('Riding Goat');
  await expect(loadButton(mounts, 'Riding Goat')).toContainText('0 of 15, 15 free');
  // A goat carries only small riders: Grukk is told so, and can't be picked.
  await riderButton(mounts, 'Riding Goat').click();
  const listed = mounts.getByRole('group', { name: "Riding Goat's rider" }).getByRole('button');
  await expect(listed.locator('strong')).toHaveText(['No rider', 'Snag', 'Grukk', 'Fizzwick']);
  await expect(listed.and(page.locator('[aria-disabled="true"]'))).toHaveText(
    /^Grukk.*Riding Goat can't carry Grukk\.$/,
  );
  await choice(mounts, 'Riding Goat', 'Snag').click();
  await expect(riderButton(mounts, 'Riding Goat')).toContainText('Snag');
  await expect(loadButton(mounts, 'Riding Goat')).toContainText('0 of 3, 3 free');
  await page.screenshot({ path: testInfo.outputPath('mounts-stable.png'), fullPage: true });
  await closeWindow(page);

  await goTo(page, 'Shop', 'Pack');
  const pack = page.getByRole('region', { name: "Snag's pack" });
  const first = pack.locator('.list-detail').getByRole('option').first();
  const item = (await first.innerText()).split(' (')[0]?.trim() as string;
  await first.click();
  await pack
    .getByRole('combobox', { name: /^Give .* to$/ })
    .selectOption({ label: 'Riding Goat (mount)' });
  await goTo(page, 'Shop', 'Loads');
  const loads = page.getByRole('region', { name: 'Loads' });
  await pickRow(page, `Riding Goat: ${item}`, loads);

  await page.getByRole('button', { name: 'Back to the map' }).click();
  await inWindow(page, 'Mounts', async (panel) => {
    await expect(riderButton(panel, 'Riding Goat')).toContainText('Snag');
    await loadButton(panel, 'Riding Goat').click();
    await expect(panel.locator('.item-line')).toContainText(item);
    await panel.getByRole('button', { name: 'Set loose Riding Goat' }).click();
    await expect(panel.getByRole('alert')).toHaveText("Take Riding Goat's load first.");
  });

  // Unloaded in the shop, it is no longer said to be loaded.
  await page.getByRole('button', { name: 'Visit Rubblegate' }).click();
  await goTo(page, 'Shop', 'Loads');
  await loads.getByRole('button', { name: 'Give to Snag' }).click();
  await inWindow(page, 'Mounts', async (panel) => {
    await expect(loadButton(panel, 'Riding Goat')).toContainText('0 of 3, 3 free');
    await expect(panel.getByRole('alert')).toHaveCount(0);
  });
});
