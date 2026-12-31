import { expect, type Page } from '@playwright/test';
import { pickTab, tabNames } from './no-scroll.ts';

// Shared by the specs that read a character's sheet, on the characters screen or in its popup.
export const sheet = (page: Page) => page.getByTestId('character-sheet');
export const sheetTabs = (page: Page) => sheet(page).locator('.tabs-fit');

/** Turns the sheet to a tab: Summary, Skills and foci, Magic, Forms, or Gear. */
export const openSheetTab = (page: Page, name: string) => pickTab(sheetTabs(page), name);

/** The text of the tab that shows, without the page buttons under it. */
const shownText = (page: Page) =>
  page.locator('#character-sheet-panel > div:not([hidden]) .pages-text').innerText();

/** Every word group in order; a table's cells come apart, since pages lay them out as blocks. */
const partsOf = (text: string) =>
  text
    .split(/[\n\t]/)
    .map((l) => l.trim().toLowerCase())
    .filter(Boolean);

/**
 * The popup's tabs hold all of the whole sheet's text, `before`, and nothing else: the same parts
 * as often, and each tab's in the sheet's own order, so no number has moved to another name.
 */
export async function expectSameSheet(page: Page, before: string, name: string): Promise<void> {
  const title = page.getByRole('dialog').getByRole('heading', { name, exact: true });
  await expect(title).toBeVisible();
  const whole = partsOf(before);
  const all = [name.toLowerCase()];
  for (const tab of await tabNames(sheetTabs(page))) {
    await openSheetTab(page, tab);
    const parts = partsOf(await shownText(page));
    let at = 0;
    for (const part of parts) {
      at = whole.indexOf(part, at) + 1;
      expect(at, `"${part}" on ${tab} is in the sheet's order`).toBeGreaterThan(0);
    }
    all.push(...parts);
  }
  expect(all.sort()).toEqual([...whole].sort());
}
