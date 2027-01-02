import { readJournal } from './journal.ts';
import { expect, test } from '@playwright/test';
import { edit, startAtBarrow } from './barrow.ts';
import { gear, line, openLine } from './inventory.ts';
import { openSheetTab } from './party-sheets.ts';

test('opens the selected party member from exploration and from inventory', async ({ page }) => {
  await startAtBarrow(page);
  const grukk = page.getByRole('button', { name: "Open Grukk's character sheet" });
  const sheet = page.getByTestId('character-sheet');
  await expect(grukk.locator('..')).toHaveAttribute('title', /Str: System Strain/);
  await grukk.click();
  await expect(sheet).toContainText('Grukk');
  await page.getByRole('button', { name: 'Back to the map' }).click();
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  await grukk.click();
  await expect(sheet).toContainText('Grukk');
  await page.getByRole('button', { name: 'Inventory', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Grukk' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: 'Snag' }).click();
  await page.getByRole('button', { name: 'Characters', exact: true }).click();
  await expect(sheet).toContainText('Snag');
  await page.getByRole('button', { name: 'Back to the dungeon' }).click();
  await expect(page.getByRole('img', { name: 'Dungeon view' })).toBeVisible();
});

// Phase 17: the starter party, the character screen, and managing gear in play.
test('sets out with the starter party and sorts gear on the inventory screen', async ({
  page,
}, testInfo) => {
  await page.goto('/#/world');
  await expect(page.getByText('The roster is empty.')).toBeVisible();
  await page.getByRole('button', { name: 'Use the starter party' }).click();
  // Those who fight stand in front, those who cast behind.
  await expect(page.getByRole('combobox', { name: 'Front row, slot 1' })).toHaveValue('gretar');
  await expect(page.getByRole('combobox', { name: 'Rear row, slot 3' })).toHaveValue('lashana');
  await page.getByRole('textbox', { name: 'Seed (optional)' }).fill('characters-e2e');
  await page.getByRole('button', { name: 'Start a new world' }).click();
  await page.getByRole('button', { name: 'Begin the journey' }).click();
  await expect(page.getByRole('group', { name: 'Overland map' })).toBeVisible();
  await edit(
    page,
    `save.members.find((m) => m.character.name === 'Marsan').character.inventory
       .push({ id: 'torch', quantity: 6, location: 'stowed' });`,
  );

  await page.getByRole('button', { name: 'Menu' }).click();
  await page
    .getByRole('navigation', { name: 'Windows' })
    .getByRole('button', { name: 'Characters' })
    .click();
  await page.getByRole('tab', { name: 'Marsan' }).click();
  await expect(page.getByTestId('character-sheet')).toContainText('Marsan');
  // Gear has a screen of its own, opened on the member whose sheet was showing.
  await page.getByRole('button', { name: 'Inventory' }).click();
  await expect(page.getByRole('tab', { name: 'Marsan' })).toHaveAttribute('aria-selected', 'true');
  await expect(gear(page)).toContainText(/\d+ of \d+, \d+ free/);
  const dagger = line(page, 'Dagger');
  await expect(dagger).toContainText('Load 1');
  // Weapons show their fighting numbers, as armor does.
  await expect(dagger).toContainText('1d4 damage');
  // Arming Drop and then moving part of the stack disarms it: the rest stays open, and asks again.
  await openLine(page, 'Torch');
  const torches = line(page, 'Torch').first();
  await torches.getByRole('spinbutton').fill('2');
  await torches.getByRole('button', { name: 'Drop', exact: true }).click();
  await expect(torches.getByRole('button', { name: 'Drop 2 for good' })).toBeVisible();
  await torches.getByRole('button', { name: 'Ready', exact: true }).click();
  const rest = line(page, 'Torch').filter({ has: page.getByRole('spinbutton') });
  await expect(rest).toContainText('× 4');
  await expect(rest.getByRole('button', { name: 'Drop', exact: true })).toBeVisible();
  await expect(gear(page).getByRole('button', { name: /for good$/ })).toHaveCount(0);
  await openLine(page, 'Dagger');
  await page.screenshot({ path: testInfo.outputPath('characters.png'), fullPage: true });
  await dagger.getByRole('button', { name: 'Drop' }).click();
  await dagger.getByRole('button', { name: 'Drop for good' }).click();
  await expect(dagger).toHaveCount(0);
  // A crafter in town breaks gear down at the workshop; the fraction waits in the stash (Salvage).
  const spear = line(page, 'Spear, Light');
  await openLine(page, 'Spear, Light');
  await spear.getByRole('button', { name: 'Salvage (0.25 wood each)' }).click();
  await spear.getByRole('button', { name: /breaks it down$/ }).click();
  await expect(spear).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Stash' })).toContainText('0.25 wood');
  await page.getByRole('button', { name: 'Back to the map' }).click();
  await expect(page.getByRole('group', { name: 'Overland map' })).toBeVisible();
  expect(await readJournal(page)).toContain('Marsan leaves behind Dagger.');
  expect(await readJournal(page)).toContain('salvages Spear, Light for 0.25 wood.');
});

test('manages characters on the Characters page, not the Overland start screen', async ({
  page,
}, testInfo) => {
  await page.goto('/#/world');
  await page.getByRole('button', { name: 'Use the starter party' }).click();
  await expect(page.getByRole('region', { name: 'Saved characters' })).toHaveCount(0);
  await page.goto('/#/builder');
  const list = page.getByRole('list', { name: 'Saved characters' });
  await expect(list.getByRole('listitem')).toHaveCount(6);
  await page.screenshot({ path: testInfo.outputPath('characters.png'), fullPage: true });
  const gretar = list.getByRole('listitem').filter({ hasText: 'Gretar' });
  await gretar.getByRole('button', { name: 'Delete' }).click();
  await gretar.getByRole('button', { name: 'Delete Gretar for good' }).click();
  await expect(page.getByRole('status')).toHaveText('Gretar is deleted.');
  await expect(list.getByRole('listitem')).toHaveCount(5);
  await page.goto('/#/world');
  const slot = page.getByRole('combobox', { name: 'Front row, slot 1' });
  await expect(slot.getByRole('option', { name: 'Marsan' })).toHaveCount(1);
  await expect(slot.getByRole('option', { name: 'Gretar' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Characters page' })).toBeVisible();
});

test('opens a sheet over the list, turns to its end, and closes it', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 900, height: 360 });
  await page.goto('/#/builder');
  const starters = ['snag', 'grukk', 'lirael', 'fizzwick'].map(
    (n) => `tools/sim/parties/starter/${n}.json`,
  );
  await page.getByLabel('Import character files').setInputFiles(starters);
  // The list scrolls when it runs past the window.
  const sheetButton = page.getByRole('button', { name: "Fizzwick's sheet" });
  await sheetButton.scrollIntoViewIfNeeded();
  await expect(sheetButton).toBeInViewport();
  await sheetButton.click();

  const dialog = page.getByRole('dialog', { name: "Fizzwick's sheet" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath('sheet-popup.png') });
  const last = dialog.getByText(/^Purse: /);
  await expect(last).toHaveCount(0);
  await openSheetTab(page, 'Gear');
  await expect(last).toHaveCount(1);
  await dialog.getByRole('group', { name: 'Gear', exact: true }).press('End');
  await expect(last).toBeInViewport({ ratio: 1 });

  // Tab stays in the sheet, away from the list it covers.
  const inside = () => dialog.evaluate((el) => el.contains(document.activeElement));
  for (const key of [...Array(8).fill('Tab'), ...Array(8).fill('Shift+Tab')]) {
    await page.keyboard.press(key);
    expect(await inside()).toBe(true);
  }

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(sheetButton).toBeFocused();
  // A click on the dim around the sheet closes it too, in a window tall enough to show any.
  await page.setViewportSize({ width: 900, height: 720 });
  await sheetButton.click();
  await page.mouse.click(4, 4);
  await expect(dialog).toHaveCount(0);
  await expect(sheetButton).toBeFocused();
  await sheetButton.click();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toHaveCount(0);
});

test('offers the ways to get characters when the roster is empty', async ({ page }) => {
  await page.goto('/#/builder');
  const empty = page.getByRole('region', { name: 'The roster is empty' });
  await expect(empty.getByRole('button', { name: 'Make a character' })).toBeVisible();
  // With no saved world there's nothing to replace, so the starter party sets out at once.
  await empty.getByRole('button', { name: 'Set out with the starter party' }).click();
  await page.getByRole('button', { name: 'Begin the journey' }).click();
  await expect(page.getByRole('group', { name: 'Overland map' })).toBeVisible();
});
