import { expect, test, type Locator, type Page } from '@playwright/test';
import { edit } from './barrow.ts';
import { beginWith } from './inventory.ts';
import { EIGHT } from './no-scroll-popups.ts';
import { openLists } from './no-scroll-windows.ts';
import { pickRow } from './rows.ts';
import { closeWindow, openWindow, windowNames } from './windows.ts';

// What the overland's list windows, the dungeon's Actions card, and the popups that wait for an
// answer keep while they turn by pages: the focus, the keys, and what a press is about.

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const button = (page: Page | Locator, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true });

/** Tab from the last of a popup's controls comes round to the first, and Shift+Tab back. */
async function expectTrapped(page: Page, popup: Locator) {
  const inside = () => popup.evaluate((el) => el.contains(document.activeElement));
  for (const key of ['Tab', 'Shift+Tab'])
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press(key);
      expect(await inside(), `${key}, press ${i + 1}`).toBe(true);
    }
}

test('an armed Abandon never carries to another quest', async ({ page }) => {
  await openLists(page);
  const quests = await openWindow(page, 'Quests');
  const detail = await pickRow(page, /^The Raider Camp/, quests);
  await button(detail, 'Abandon The Raider Camp').click();
  await expect(button(detail, 'Abandon for good')).toBeVisible();
  await pickRow(page, /^Letters for Grimcairn/, quests);
  await expect(button(detail, 'Abandon for good')).toHaveCount(0);
  await expect(button(detail, 'Abandon Letters for Grimcairn')).toBeVisible();
  // Coming back finds the first one unarmed too.
  await pickRow(page, /^The Raider Camp/, quests);
  await expect(button(detail, 'Abandon for good')).toHaveCount(0);
  await expect(quests.getByRole('option')).toHaveCount(11);
});

test('a window that empties closes, gives focus back, and leaves the menu', async ({ page }) => {
  await beginWith(
    page,
    `save.quests['bandit-camp'] = { status: 'active', step: 0, acceptedDay: 0 };`,
  );
  expect(await windowNames(page)).toContain('Quests');
  const quests = await openWindow(page, 'Quests');
  await button(quests, 'Abandon The Raider Camp').click();
  await button(quests, 'Abandon for good').click();
  await expect(quests).toBeHidden();
  await expect(button(page, 'Menu')).toBeFocused();
  expect(await windowNames(page)).not.toContain('Quests');
});

test('the lists name their rows, and one just made is picked', async ({ page }) => {
  await openLists(page);
  const projects = await openWindow(page, 'Projects');
  const found = await pickRow(page, /^Found an arena/, projects);
  await button(found, 'Found an arena').click();
  await expect(projects.getByRole('option', { selected: true })).toContainText(
    'An arena in Cinderhold',
  );
  await expect(
    projects.getByRole('group', { name: 'An arena in Cinderhold', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(projects).toBeHidden();
  await expect(button(page, 'Menu')).toBeFocused();
});

test('a double click never presses the button that its first click put there', async ({ page }) => {
  await openLists(page);
  const projects = await openWindow(page, 'Projects');
  await expect(projects).toContainText('Renown: 40');
  const found = await pickRow(page, /^Found an arena/, projects);
  // By its left edge, where "Put in Renown" comes to stand.
  await button(found, 'Found an arena').dblclick({ position: { x: 12, y: 12 } });
  const put = button(found, /^Put in Renown/);
  await expect(put).toBeVisible();
  await expect(projects).toContainText('Renown: 40');
  // A click of its own still does it.
  await put.click();
  await expect(projects).not.toContainText('Renown: 40');
  await closeWindow(page);

  const quests = await openWindow(page, 'Quests');
  const quest = await pickRow(page, /^The Raider Camp/, quests);
  await button(quest, 'Abandon The Raider Camp').dblclick();
  await expect(button(quest, 'Abandon for good')).toBeVisible();
  await expect(quests.getByRole('option', { name: /^The Raider Camp/ })).toBeVisible();
});

test('an encounter and a lock leave the keys to the screen under them', async ({ page }) => {
  await beginWith(page, `save.position = { col: 5, row: 10 };`);
  await button(page, 'Enter The Old Barrow').click();
  await edit(
    page,
    `const d = save.dungeon;
     save.chests.push({ at: d.dungeon + '/' + d.level + '/' + d.at.x + ',' + d.at.y,
       difficulty: 100, trap: null, trapState: 'hidden', looked: true, heavy: false, vault: false,
       spoils: null, cache: null, loot: null, animated: null });`,
  );
  const lock = page.getByRole('dialog', { name: 'A locked chest' });
  await expect(lock).toBeVisible();
  await expect(lock).not.toHaveAttribute('aria-modal', 'true');
  const facing = page.locator('.world-bar strong').first();
  const before = await facing.innerText();
  await page.keyboard.press('d');
  await expect(facing).not.toHaveText(before);
  await expect(lock).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(lock).toHaveCount(0);

  await edit(
    page,
    `save.chests = [];
     save.encounter = { enemies: [['thug-or-militia']], nature: 'hostile', reaction: 'expected',
       parleyed: false, captive: null, offer: null, quest: null, hostile: true, spotted: false,
       text: 'A thug bars the way.' };`,
  );
  const met = page.getByRole('dialog', { name: 'Encounter' });
  await expect(met).toBeVisible();
  // Escape is no answer to it, and the keys' own help still opens over it.
  await page.keyboard.press('Escape');
  await expect(met).toBeVisible();
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', { name: 'Keys' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(met).toBeVisible();
});

test.describe('on a phone', () => {
  test.use(PHONE);

  test('the dungeon keeps its likeliest actions in the bar and the rest behind Actions', async ({
    page,
  }) => {
    await beginWith(page, `${EIGHT} save.position = { col: 5, row: 10 };`);
    // The map keeps its own in the bar.
    await expect(button(page, 'Plan')).toBeVisible();
    await expect(button(page, 'Journal')).toBeVisible();
    await button(page, 'Enter The Old Barrow').click();
    await expect(button(page, 'Climb out of The Old Barrow')).toBeVisible();
    await expect(button(page, 'Journal')).toHaveCount(0);

    const opener = button(page, 'Actions');
    await opener.focus();
    await page.keyboard.press('Enter');
    const card = page.getByRole('dialog', { name: 'Actions' });
    await expect(card).toBeVisible();
    await expect(button(card, 'Search (1 turn)')).toBeVisible();
    await expectTrapped(page, card);
    await page.keyboard.press('Escape');
    await expect(card).toHaveCount(0);
    await expect(opener).toBeFocused();

    // The journal closes back to Actions, whose card closed as it opened.
    await opener.click();
    await button(card, 'Journal').click();
    await expect(card).toHaveCount(0);
    const log = page.getByRole('dialog', { name: 'Journey log' });
    await expect(log).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(log).toHaveCount(0);
    await expect(opener).toBeFocused();

    // An action closes the card and is done.
    await opener.click();
    const turn = page.locator('.world-bar').getByText(/Turn \d+/);
    const before = await turn.innerText();
    await button(card, 'Search (1 turn)').click();
    await expect(card).toHaveCount(0);
    await expect(turn).not.toHaveText(before);
  });

  test('a window closes by its button beside the heading', async ({ page }) => {
    await openLists(page);
    const factions = await openWindow(page, 'Factions');
    await expect(factions).toBeVisible();
    await closeWindow(page);
    await expect(factions).toBeHidden();
    await expect(button(page, 'Menu')).toBeFocused();
  });
});
