import { expect, type Locator, type Page } from '@playwright/test';
import { createRng } from '../src/rules/rng.ts';
import { openHeavyCampaign } from './campaign-saves.ts';
import { beginWith } from './inventory.ts';
import { expectNoScroll, expectNoScrollPaged } from './no-scroll.ts';
import { importAndOpen } from './wizard.ts';
import { openSheetTab, sheet } from './party-sheets.ts';

const menu = (page: Page) => page.locator('.app-menu');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** The last quarter of a day with no food and four quests out of time: a camp gives five notices. */
export const FIVE_NOTICES = `save.rng = ${JSON.stringify(createRng('a').state())};
  save.position = { col: 4, row: 8 }; save.quarter = 3; save.rations = 0; save.day = 40;
  for (const id of ['bandit-camp', 'letters', 'barrow-bones', 'corpse-road'])
    save.quests[id] = { status: 'active', step: 0, acceptedDay: 0 };`;

/** The open menu on each of its pages, then closed by Escape with the focus back on ☰. */
async function walkMenu(page: Page, where: string) {
  await button(page, 'Menu').click();
  await expect(menu(page).getByRole('navigation')).toBeVisible();
  await expectNoScrollPaged(page, where, menu(page));
  await page.keyboard.press('Escape');
  await expect(menu(page).getByRole('navigation')).toHaveCount(0);
  await expect(button(page, 'Menu')).toBeFocused();
}

/** The ☰ menu, with every window the map has in it, and the keys' sheet. */
export async function walkMenus(page: Page): Promise<void> {
  await page.goto('/#/title');
  await walkMenu(page, 'the menu: sections');
  await beginWith(page, FIVE_NOTICES);
  // The menu lists a window with anything in it, so one line puts in those this save leaves out.
  const all = await page.evaluate(() => {
    const windows = [...document.querySelectorAll('[data-window]')];
    for (const el of windows) if (!el.childElementCount) el.append(document.createElement('p'));
    return windows.length;
  });
  await button(page, 'Plan').click();
  await page.keyboard.press('Escape');
  await button(page, 'Menu').click();
  await expect(menu(page).locator('.app-menu-pick')).toHaveCount(all + 4);
  await page.keyboard.press('Escape');
  await walkMenu(page, 'the menu: every window');

  await page.keyboard.press('?');
  const keys = page.getByRole('dialog', { name: 'Keys' });
  await expect(keys).toBeVisible();
  await expectNoScrollPaged(page, 'the keys', keys);
  await page.keyboard.press('?');
  await expect(keys).toHaveCount(0);
  await walkNotices(page);
}

/** The ☰ menu in a Chrome campaign, on its title and on the map. */
export async function walkChromeMenu(page: Page): Promise<void> {
  await openHeavyCampaign(page, 6);
  await walkMenu(page, 'the menu: a Chrome campaign');
  await page.goto('/#/chrome');
  await walkMenu(page, 'the menu: Chrome sections');
}

/** Five notices with six members' strain among them, in full or opened from their one line. */
async function walkNotices(page: Page) {
  await button(page, 'Camp for the quarter').click();
  const line = page.locator('.toast-open');
  const full = page.locator('.toasts .toast');
  await expect(line.or(full.first()).first()).toBeVisible();
  await expectNoScroll(page, 'the notices, as they come');
  if (await line.count()) await line.click();
  await expect(full).toHaveCount(5);
  await expectNoScroll(page, 'the notices, all open');
  // The list is a log: the last notice's own button is at its end.
  const last = full.last().getByRole('button', { name: 'Dismiss' });
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 0.97 });
  await expectNoScroll(page, 'the notices, at the end');
}

/** A spell's long description, over the sheet it was opened from; only touch has these. */
export async function walkHint(page: Page): Promise<void> {
  await importAndOpen(page, 'tools/sim/parties/starter/fizzwick.json', 'Fizzwick');
  await openSheetTab(page, 'Magic');
  const about = sheet(page).getByRole('button', { name: /^About / });
  if (!(await page.evaluate(() => matchMedia('(hover: none)').matches))) {
    await expect(about).toHaveCount(0);
    return;
  }
  await expect(about).not.toHaveCount(0);
  for (const name of await about.evaluateAll((all) => all.map((el) => el.ariaLabel ?? ''))) {
    const open = sheet(page).getByRole('button', { name, exact: true });
    await open.click();
    const hint = page.getByRole('dialog', { name: name.replace('About ', ''), exact: true });
    await expect(hint).toBeVisible();
    await expectNoScrollPaged(page, `the description: ${name}`, hint);
    await page.keyboard.press('Escape');
    await expect(hint).toHaveCount(0);
    await expect(open).toBeFocused();
    await expect(open).toBeInViewport({ ratio: 0.97 });
    await turnedOver(page, open, hint);
  }
}

/** The phone turned on its side while a description is open cuts the sheet's pages anew. */
async function turnedOver(page: Page, open: Locator, hint: Locator) {
  const size = page.viewportSize();
  if (!size) throw new Error('The window has no size');
  await open.click();
  await expect(hint).toBeVisible();
  await page.setViewportSize({ width: size.height, height: size.width });
  await expectNoScroll(page, 'a description, turned on its side');
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await expect(open).toBeInViewport({ ratio: 0.97 });
  await page.setViewportSize(size);
}
