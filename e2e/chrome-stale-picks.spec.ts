import { expect, test } from '@playwright/test';
import { createRng } from '../src/rules/rng.ts';
import { editWorld, openHeavyCampaign, openTab, toScreen } from './campaign-saves.ts';
import { pickRow } from './rows.ts';

// What was picked on a town page can go while the page stays open.
test('moves on from a row that was sold and a syndrome the patient now has', async ({ page }) => {
  await openHeavyCampaign(page, 6);
  // With these dice the surgery goes well.
  await editWorld(page, 'w.rng = more; w.stash.scrap = 90000;', createRng(3).state());
  await toScreen(page, /^Last Stop/);
  await openTab(page, 'Trade');
  await page.getByRole('tab', { name: 'Sell', exact: true }).click();
  const goods = page.getByRole('listbox', { name: 'To sell' });
  await pickRow(page, /^Wand of /);
  const rows = await goods.getByRole('option').allTextContents();
  const at = rows.findIndex((row) => row.startsWith('Wand of '));
  const next = rows[at + 1] as string;
  await page.getByRole('button', { name: /^Sell Wand of / }).click();
  await expect(goods.getByRole('option', { name: /^Wand of / })).toHaveCount(0);
  await expect(goods.getByRole('option', { selected: true })).toHaveText(next);
  const pane = page.getByRole('group', { name: next.split(' · ')[0] as string, exact: true });
  await expect(pane.getByRole('button', { name: /^Sell / })).toBeVisible();

  await openTab(page, 'Doc');
  await page.getByRole('combobox', { name: 'Patient' }).selectOption({ label: 'Rook' });
  const install = await pickRow(page, /^Install: /);
  const syndrome = install.getByRole('combobox', { name: 'Chrome syndrome' });
  await syndrome.selectOption('cold');
  await install.getByRole('button', { name: /^Install / }).click();
  await expect(syndrome.locator('option[value="cold"]')).toHaveCount(0);
  await expect(syndrome.locator('option:checked')).toHaveText('none');
});
