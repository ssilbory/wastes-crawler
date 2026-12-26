import { expect, test, type Locator, type Page } from '@playwright/test';
import { editWorld } from './campaign-saves.ts';
import { ROSTER } from './chrome-wastes-world.ts';

// Every control can be reached: a fight fits the window, and the screens taller than it scroll with
// the wheel.
const ROOK = JSON.parse(ROSTER).operators[0];
const GUNS = ['light-pistol', 'heavy-pistol', 'rifle', 'combat-rifle', 'submachine-gun', 'shotgun'];
const BLADES = ['knife', 'club', 'spear', 'sword', 'big-sword', 'advanced-knife', 'advanced-sword'];

const seed = (page: Page, operators: readonly unknown[]) =>
  page.addInitScript(
    (text) => localStorage.setItem('wastes-crawler.chrome.operators', text),
    JSON.stringify({ kind: 'chrome-wastes-roster', operators }),
  );
const twelve = Array.from({ length: 12 }, (_, i) => ({
  ...ROOK,
  id: `rook-${i + 1}`,
  name: `Rook ${i + 1}`,
}));

/** The control's middle when a click there would land on it. */
const target = (control: Locator) =>
  control.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const at = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    const hit = document.elementFromPoint(at.x, at.y);
    return hit && el.contains(hit) ? at : null;
  });

/** Turns the wheel over `over` until the control shows, then clicks it with the mouse. */
async function wheelAndClick(page: Page, over: Locator, control: Locator) {
  // Playwright's own click would scroll even a box that a player can't.
  const box = await over.boundingBox();
  const size = page.viewportSize();
  if (!box || !size) throw new Error('Nothing to scroll');
  const bottom = Math.min(box.y + box.height, size.height);
  await page.mouse.move(box.x + box.width / 2, (Math.max(box.y, 0) + bottom) / 2);
  await expect(async () => {
    if (!(await target(control))) await page.mouse.wheel(0, 60);
    expect(await target(control)).not.toBeNull();
  }).toPass({ timeout: 5000, intervals: [50] });
  const at = await target(control);
  if (at) await page.mouse.click(at.x, at.y);
}

/** The field, the crew, End turn, and the log, or its button, all show, whatever the orders. */
async function expectFightInView(page: Page, field: Locator) {
  await expect(page.getByRole('button', { name: 'End turn' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('group', { name: 'Acting' })).toBeInViewport({ ratio: 1 });
  await expect(field).toBeInViewport();
  const log = page.getByRole('region', { name: 'Fight log' });
  await expect(
    log.or(page.getByRole('button', { name: 'Log', exact: true })).first(),
  ).toBeInViewport({
    ratio: 1,
  });
}

test('reaches the last of twelve operators and the end of a sheet', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await seed(page, twelve);
  await page.goto('/#/chrome');
  const main = page.getByRole('main');
  await wheelAndClick(page, main, page.getByRole('link', { name: 'Sheet' }).last());
  await expect(page).toHaveURL(/sheet\/rook-12$/);
  const sheet = page.getByRole('region', { name: 'Operator sheet' });
  await expect(sheet).toContainText('Rook 12');
  await page.mouse.wheel(0, 5000);
  await expect(page.getByRole('region', { name: 'The rig' })).toBeInViewport({ ratio: 1 });
});

test('shows the last line of a sheet taller than the window', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 576 });
  const inventory = [...GUNS, ...BLADES].map((id) => ({ kind: 'weapon', id, quantity: 1 }));
  await seed(page, [{ ...ROOK, inventory: [ROOK.inventory[0], ...inventory] }]);
  await page.goto('/#/chrome/sheet/rook');
  const sheet = page.getByRole('region', { name: 'Operator sheet' });
  expect((await sheet.boundingBox())?.height).toBeGreaterThan(576);
  await wheelAndClick(page, page.getByRole('main'), sheet.locator(':scope > p').last());
});

test('reaches Roll out in a road practice fight as it opens', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await seed(page, twelve);
  await page.goto('/#/chrome/skirmish/seed/road-2');
  await page.getByRole('button', { name: 'On the road' }).click();
  await page.getByRole('checkbox', { name: 'Rook 1', exact: true }).check();
  const rollOut = page.getByRole('button', { name: 'Roll out' });
  await wheelAndClick(page, page.getByRole('main'), rollOut);
  await expect(page.getByRole('region', { name: 'Chase' })).toBeVisible();
});

test('picks the last of many weapons and keeps it in hand', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const weapons = [...GUNS, ...BLADES].map((id) => ({ kind: 'weapon', id, quantity: 1 }));
  await seed(page, [{ ...ROOK, inventory: [ROOK.inventory[0], ...weapons] }]);
  await page.goto('/#/chrome/skirmish/seed/e2e-2');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('combobox', { name: 'Starting range' }).selectOption('melee');
  await page.getByRole('button', { name: 'Fight' }).click();
  const field = page.getByRole('group', { name: 'The fight' });
  await expectFightInView(page, field);
  const orders = page.getByRole('region', { name: "Rook's orders" });
  const row = orders.getByRole('group', { name: 'Weapon' });
  await expect(row.getByRole('button', { name: 'Light Pistol' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // One before the first is the last.
  await orders.getByRole('button', { name: 'Previous weapon' }).click();
  const fists = row.getByRole('button', { name: 'Unarmed Attack' });
  await expect(fists).toHaveAttribute('aria-pressed', 'true');
  await expectFightInView(page, field);
  await orders.getByRole('button', { name: /^Strike: Unarmed Attack/ }).click();
  await expect(page.getByRole('group', { name: 'Acting' }).getByTitle(/^Main spent/)).toBeVisible();
  await expect(fists).toHaveAttribute('aria-pressed', 'true');
  await expectFightInView(page, field);
});

test('reaches Run, Fight, and the orders on a landscape phone', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await seed(page, [ROOK]);
  // A fixed seed: three gang members on motorcycles wait at 10,12, and all three catch the rig.
  await page.goto('/#/chrome/wastes/seed/rig-2275');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.locator('[data-hex="10,12"]').click();
  await page.getByRole('button', { name: 'Drive today only' }).click();
  const chase = page.getByRole('region', { name: 'Chase' });
  await expect(chase).toContainText(/the crew wins \d+%/);
  // The orders stand under the road, where the map's actions were.
  const orders = page.getByRole('group', { name: 'Encounter' });
  await expect(orders.getByRole('button', { name: 'Fight' })).toBeInViewport({ ratio: 1 });
  await expect(orders.getByRole('button', { name: 'Run' })).toBeInViewport({ ratio: 1 });
  await orders.getByRole('button', { name: 'Run' }).click();
  await expect(chase).toContainText('have the rig.');
  await expect(orders.getByRole('button', { name: 'Fight' })).toBeInViewport({ ratio: 1 });
  await orders.getByRole('button', { name: 'Fight' }).click();
  await expectFightInView(page, page.getByRole('group', { name: 'The road' }));
  const turn = page.getByRole('region', { name: "Rook's orders" });
  await turn.getByRole('tab', { name: 'Move', exact: true }).click();
  const bail = turn.getByRole('button', { name: 'Bail out of The Rig' });
  await expect(bail).toBeInViewport({ ratio: 1 });
  await bail.click();
  // Out from behind the wheel with the Move spent, Rook has nothing left, and the turn ends.
  await expect(bail).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/round 2$/);
});

test('keeps the screen tabs in view with a crew of sixteen on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await seed(page, [ROOK]);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await expect(page.getByRole('heading', { name: 'The City Edge: day 1' })).toBeVisible();
  await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const w = JSON.parse(localStorage.getItem(key) as string);
    const extra = Array.from({ length: 15 }, (_, i) => ({
      ...w.crew[0],
      id: `extra-${i}`,
      name: `Wilhelmina Strand ${i}`,
    }));
    w.crew.push(...extra);
    localStorage.setItem(key, JSON.stringify(w));
  });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Make camp' })).toBeInViewport({ ratio: 1 });
  const tabs = page.getByRole('navigation', { name: 'Screens' });
  await tabs.getByRole('button', { name: 'Gate Nine' }).click();
  await expect(tabs.getByRole('button', { name: 'Map' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Crew 16', exact: true })).toBeInViewport({
    ratio: 1,
  });
  // The names give way to a button on a narrow bar, and come back on a wider one.
  await editWorld(page, 'w.crew.length = 3;');
  await tabs.getByRole('button', { name: 'Gate Nine' }).click();
  await expect(page.getByRole('button', { name: 'Crew 3', exact: true })).toBeVisible();
  await page.setViewportSize({ width: 1140, height: 620 });
  await expect(page.getByRole('group', { name: 'Crew', exact: true })).toBeVisible();
});

/** Every name on the Crew popup's pages, paging forward from the first. */
async function crewListed(page: Page): Promise<string[]> {
  const dialog = page.getByRole('dialog', { name: 'Crew' });
  const next = dialog.locator('.pager').getByRole('button', { name: 'Next' });
  const names: string[] = [];
  for (;;) {
    names.push(...(await dialog.getByRole('option').allInnerTexts()));
    if ((await next.count()) === 0 || (await next.getAttribute('aria-disabled')) !== 'false')
      return names;
    await next.click();
  }
}

for (const { magic, width, height, names } of [
  {
    magic: false,
    width: 320,
    height: 568,
    names: ['Mara Vale', 'Ives Calder', 'Nell Soto', 'Jin Park', 'Bram Ostrow', 'Dagny Lusk'],
  },
  {
    magic: true,
    width: 390,
    height: 844,
    names: [
      'Mara Vale',
      'Ives Calder',
      'Nell Soto',
      'Jin Park',
      'Sera Voss',
      'Odile Varn',
      'Ansel Morrow',
    ],
  },
]) {
  test(`lists the starter crew of ${names.length} behind a button at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/#/chrome/wastes');
    await page
      .getByRole('region', { name: 'Slot 1' })
      .getByRole('button', { name: 'New game' })
      .click();
    if (magic) await page.getByRole('radio', { name: /The magical world/ }).check();
    await page.getByRole('button', { name: 'Use the starter crew' }).click();
    await page.getByRole('button', { name: 'Roll out' }).click();
    const button = page
      .locator('.crew-summary')
      .getByRole('button', { name: `Crew ${names.length}`, exact: true });
    await expect(button).toBeInViewport({ ratio: 1 });
    await button.click();
    const listed = await crewListed(page);
    expect(listed).toHaveLength(names.length);
    for (const name of names) expect(listed.some((l) => l.startsWith(name))).toBe(true);
  });
}
