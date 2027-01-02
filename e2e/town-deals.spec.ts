import { expect, test, type Page } from '@playwright/test';
import { beginWith, saved } from './inventory.ts';
import { BESIEGED } from './no-scroll-town.ts';
import { pickRow } from './rows.ts';
import { goTo } from './town-tabs.ts';

// What a town's button does when the row under it goes: no second deal, no wrong one.

const KIT = `
  save.purse = 1000;
  m('Gretar').character.inventory = [
    { id: 'mace', quantity: 1, location: 'worn' },
    { id: 'halberd', quantity: 1, location: 'readied' },
    { id: 'crowbar', quantity: 1, location: 'stowed' },
    { id: 'rope-50', quantity: 1, location: 'stowed' },
    { id: 'torch', quantity: 9, location: 'stowed' },
    { id: 'rope-50', quantity: 1, location: 'stowed' },
    { id: 'lantern', quantity: 1, location: 'stowed' }];`;
const ALL = [
  'mace 1 worn',
  'halberd 1 readied',
  'crowbar 1 stowed',
  'rope-50 1 stowed',
  'torch 9 stowed',
  'rope-50 1 stowed',
  'lantern 1 stowed',
];
const without = (...gone: number[]) => ALL.filter((_, i) => !gone.includes(i));

const visit = (page: Page) =>
  page.getByRole('button', { name: 'Visit Rubblegate', exact: true }).click();

async function openPack(page: Page) {
  await beginWith(page, KIT);
  await visit(page);
  await goTo(page, 'Shop', 'Pack');
  await page.getByRole('combobox', { name: 'Whose' }).selectOption({ label: 'Gretar' });
  return page.getByRole('region', { name: "Gretar's pack" });
}

test('sells the line picked and keeps to the one after it', async ({ page }) => {
  const pack = await openPack(page);
  const sell = pack.getByRole('button', { name: /^Sell \(/ });
  const picked = pack.locator('.pager-row[aria-selected="true"]');
  const pick = (name: string, nth = 0) =>
    pack.locator('.list-detail').getByRole('option', { name }).nth(nth).click();
  // The first of two alike: the line after it is the one that is then in hand.
  await pick('Rope, 50');
  await sell.click();
  await expect.poll(() => saved(page, 'Gretar')).toEqual(without(3));
  await expect(picked).toHaveText(/Torch ×9/);
  await pick('Crowbar');
  await sell.click();
  await expect.poll(() => saved(page, 'Gretar')).toEqual(without(2, 3));
  await pick('Rope, 50');
  await sell.click();
  await expect.poll(() => saved(page, 'Gretar')).toEqual(without(2, 3, 5));
});

test('sells one line for a double click, and as many as are asked for', async ({ page }) => {
  const pack = await openPack(page);
  await pickRow(page, 'Crowbar', pack);
  await pack.getByRole('button', { name: /^Sell \(/ }).dblclick();
  await expect.poll(() => saved(page, 'Gretar')).toEqual(without(2));
  // The number goes back to one once those have been sold.
  await pickRow(page, /^Torch/, pack);
  const many = pack.getByRole('spinbutton', { name: 'How many torch to sell' });
  await many.fill('4');
  await pack.getByRole('button', { name: /^Sell 4 \(/ }).click();
  await expect.poll(() => saved(page, 'Gretar')).toContain('torch 5 stowed');
  await expect(many).toHaveValue('1');
  // Nor is it kept for the next line with several.
  await many.fill('3');
  await pickRow(page, 'Lantern', pack);
  await expect(pack.getByRole('button', { name: /^Sell \(/ })).toBeVisible();
});

test('sells the second of two alike alone for a double click, and goes on to the next line', async ({
  page,
}) => {
  const pack = await openPack(page);
  await pack.locator('.list-detail').getByRole('option', { name: 'Rope, 50' }).nth(1).click();
  await pack.getByRole('button', { name: /^Sell \(/ }).dblclick();
  await expect.poll(() => saved(page, 'Gretar')).toEqual(without(5));
  await expect(pack.locator('.pager-row[aria-selected="true"]')).toHaveText(/Lantern/);
  // A stack is still sold down as fast as its button is pressed.
  await pickRow(page, /^Torch/, pack);
  await pack.getByRole('button', { name: /^Sell \(/ }).dblclick();
  await expect.poll(() => saved(page, 'Gretar')).toContain('torch 7 stowed');
});

test('takes one of two alike from a porter for a double click', async ({ page }) => {
  await beginWith(
    page,
    `m('Gretar').character.inventory = [];
     const at = [0, 1].flatMap((row) => [0, 1, 2, 3].map((column) => ({ row, column })))
       .find((a) => !save.members.some((x) => x.row === a.row && x.column === a.column));
     const rope = { id: 'rope-50', quantity: 1, location: 'stowed' };
     save.npcs = [{ id: 'npc-0', kind: 'hireling', type: 'porter', name: 'Oda', hp: 4, maxHp: 4,
       ...at, quitting: false, owed: 0, refund: 0, inventory: [rope, { ...rope }] }];`,
  );
  await visit(page);
  await goTo(page, 'Shop', 'Loads');
  const loads = page.getByRole('region', { name: 'Loads', exact: true });
  await loads
    .getByRole('combobox', { name: 'Give to', exact: true })
    .selectOption({ label: 'Gretar' });
  await loads.locator('.list-detail').getByRole('option', { name: 'Rope, 50' }).nth(1).click();
  await loads.getByRole('button', { name: 'Give to Gretar' }).dblclick();
  await expect.poll(() => saved(page, 'Gretar')).toEqual(['rope-50 1 stowed']);
});

test('asks again before selling the next thing in use', async ({ page }) => {
  const pack = await openPack(page);
  const sure = pack.getByRole('button', { name: 'Sell for good' });
  const sell = pack.getByRole('button', { name: /^Sell \(/ });
  await pickRow(page, 'Mace (worn)', pack);
  await sell.click();
  await expect(sure).toBeVisible();
  await pickRow(page, 'Halberd (readied)', pack);
  await expect(sure).toHaveCount(0);
  await pickRow(page, 'Mace (worn)', pack);
  await expect(sure).toHaveCount(0);
  await sell.click();
  // A second click on the sale can't land on the next line's.
  await sure.dblclick();
  await expect.poll(() => saved(page, 'Gretar')).toEqual(without(0));
  await expect(sure).toHaveCount(0);
});

test('keeps the keyboard in the list as its rows are sold', async ({ page }) => {
  const pack = await openPack(page);
  for (const [i, name] of ['Crowbar', 'Lantern'].entries()) {
    await pickRow(page, name, pack);
    await pack.getByRole('button', { name: /^Sell \(/ }).focus();
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await saved(page, 'Gretar')).length).toBe(ALL.length - 1 - i);
    expect(await pack.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
});

test('buys the last of a thing once for a double click', async ({ page }) => {
  await beginWith(
    page,
    `save.purse = 9000;
     const sword = { weapon: 'sword-long', bonus: 1 };
     const stock = [sword, { ...sword, weapon: 'mace' }, { ...sword, weapon: 'halberd' }];
     save.craftsmen = { 'smith-westhold': { since: save.day, pool: 0, stock, goods: [], parts: {} } };`,
  );
  await visit(page);
  await goTo(page, 'Craftsman', 'Magic');
  const sale = page.getByRole('region', { name: 'Magic gear for sale' });
  await sale.getByRole('button', { name: /^Buy/ }).dblclick();
  await expect(sale.locator('.list-detail').getByRole('option')).toHaveCount(2);
});

test('keeps a half-made pick when another tab is looked at', async ({ page }) => {
  await beginWith(page, KIT);
  await visit(page);
  await goTo(page, 'Shop', 'Buy');
  const stock = page.getByRole('region', { name: 'Buy', exact: true });
  await pickRow(page, /^Torch · /, stock);
  await stock.getByRole('spinbutton', { name: 'How many' }).fill('7');
  await goTo(page, 'Shop', 'Sell loot');
  await goTo(page, 'Tavern', 'Rumors');
  await goTo(page, 'Shop', 'Buy');
  await expect(stock.getByRole('spinbutton', { name: 'How many' })).toHaveValue('7');
  await expect(
    stock.getByRole('option', { selected: true }).filter({ hasText: 'Torch' }),
  ).toHaveCount(1);
});

test('takes one step of a level for a double click', async ({ page }) => {
  // A warrior's level has two steps, and the second's button is where the first's was.
  await beginWith(
    page,
    `Object.assign(m('Talus').character, { xp: 3, arts: [], spells: { known: [], prepared: [] },
       classes: { current: 'full-warrior', levels: { 'full-warrior': 1 } } });`,
  );
  await visit(page);
  await goTo(page, 'Training', 'Level');
  await page.getByRole('combobox', { name: 'Who' }).selectOption({ label: 'Talus' });
  await page.getByRole('button', { name: 'Level up', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Level up Talus' });
  await dialog.getByRole('combobox').first().selectOption({ index: 1 });
  await dialog.getByRole('button', { name: 'On to skills' }).dblclick();
  await expect(dialog.getByRole('region', { name: 'Skills' })).toBeVisible();
  // A press on the dim around it loses nothing either.
  await page.mouse.click(2, 2);
  await expect(dialog.getByRole('region', { name: 'Skills' })).toBeVisible();
});

test('says one prayer for a double click, though the next to pray takes the place', async ({
  page,
}) => {
  await beginWith(
    page,
    `save.position = { col: 20, row: 8 };
     save.visited.push('20,8');
     for (const x of save.members) {
       x.character.skills.pray = 1;
       x.character.strain = { value: 3, broken: false };
     }`,
  );
  await page.getByRole('button', { name: 'Visit Scrapmarch', exact: true }).click();
  await goTo(page, 'Inn and healer', 'Mortuary');
  const pray = page.getByRole('group', { name: 'Pray', exact: true });
  await expect(pray.getByRole('combobox', { name: 'Who prays' }).locator('option')).toHaveCount(6);
  await pray.getByRole('button', { name: 'Pray', exact: true }).dblclick();
  await expect(pray.getByRole('combobox', { name: 'Who prays' }).locator('option')).toHaveCount(5);
});

test('keeps the keyboard in the town when a button goes with its deed', async ({ page }) => {
  await beginWith(
    page,
    `save.purse = 9000; save.loot = [{ count: 3, sides: 6 }];
     m('Talus').character.classes = { current: 'full-warrior', levels: { 'full-warrior': 4 } };`,
  );
  await visit(page);
  const on = page.locator('.town :focus');
  /** Presses a button that then goes, or has nothing left to do. */
  const press = async (name: string | RegExp) => {
    const button = page.getByRole('button', { name });
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(button.and(page.locator(':enabled'))).toHaveCount(0);
  };
  // The tab's first panel is seen, then hidden: it must not be what takes the focus.
  await goTo(page, 'Tavern', 'Party');
  await goTo(page, 'Tavern', 'Rumors');
  await press(/^Buy a trade-route map/);
  await expect(on).toHaveAttribute('aria-label', 'About: Rumors');
  await goTo(page, 'Shop', 'Buy');
  await goTo(page, 'Shop', 'Sell loot');
  await press('Sell the loot');
  await expect(on).toHaveAttribute('aria-label', 'About: Sell loot');
  await goTo(page, 'Training', 'Class');
  await page.getByRole('combobox', { name: 'Who' }).selectOption({ label: 'Talus' });
  await press('Switch class');
  await expect(on).toHaveText('Cancel');
  await press('Cancel');
  await expect(on).toHaveText('Switch class');
});

test('names the panel of a tab with no tabs of its own', async ({ page }) => {
  // A held town's inn is all that is left of its inn and healer.
  await beginWith(page, BESIEGED);
  await page.getByRole('button', { name: 'Visit Lanternfall', exact: true }).click();
  await goTo(page, 'Inn and healer');
  await expect(page.getByRole('group', { name: "At the inn and the healer's" })).toBeVisible();
  // No panel points at a label that isn't there.
  const lost = page
    .locator('[role="tabpanel"]')
    .evaluateAll(
      (all) =>
        all.filter((el) => !document.getElementById(el.getAttribute('aria-labelledby') ?? ''))
          .length,
    );
  expect(await lost).toBe(0);
});
