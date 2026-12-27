import { expect, test, type Page } from '@playwright/test';
import { JIN, MAXINE } from './chrome-fighters.ts';
import {
  ANA,
  BEX,
  TOUGH,
  button,
  card,
  logText,
  more,
  ordersOf,
  own,
  pass,
  skirmish,
  wait,
} from './chrome-turns.ts';
import { openFight } from './fight-harness.ts';
import { expectNoScroll } from './no-scroll.ts';
import { largeText } from './settings.ts';

// A Chrome fight on foot seen from the side (Sam's calls, 2026-12-26): press a foe, then an order.
const KILLERS = { foe: TOUGH, count: '3' };
const FOE = 'Legendary Hired Killer';
const figure = (page: Page, name: string) => page.getByTitle(new RegExp(`^${name} ·`)).first();
const picked = (page: Page) => page.getByRole('group', { name: 'Orders to show' });
const foeCard = (page: Page) => page.locator('.foot-card-enemy');
const orders = (page: Page) => page.locator('.battle-orders .foot-order');
const keysShown = (page: Page) => orders(page).locator('kbd').allTextContents();

test('gives an order to the foe pressed on the scene', async ({ page }) => {
  await skirmish(page, [ANA, BEX], KILLERS);
  await expect(figure(page, `${FOE} 1`)).toHaveAttribute('aria-pressed', 'true');
  await figure(page, `${FOE} 3`).click();
  await pass(page);
  await expect(figure(page, `${FOE} 3`)).toHaveAttribute('aria-pressed', 'true');
  await expect(picked(page)).toContainText(`${FOE} 3`);
  await button(page, /^Shoot: Rifle/).click();
  await pass(page);
  expect((await logText(page)).join()).toMatch(/Ana (hits|misses) Legendary Hired Killer 3/);
  // The target stays for the next of the crew.
  await expect(ordersOf(page, 'Bex')).toBeVisible();
  await expect(picked(page)).toContainText(`${FOE} 3`);
});

test('lists moves for the one acting, and keeps each order on its own key', async ({ page }) => {
  await skirmish(page, [ANA, BEX], KILLERS);
  expect(await keysShown(page)).toEqual(['1', '3']);
  await figure(page, 'Ana').click();
  await pass(page);
  expect(await keysShown(page)).toEqual(['5', '6', '7', '8']);
  await page.keyboard.press('7');
  await pass(page);
  // The best cover in reach is taken: its row goes, and no other takes its key.
  await expect(figure(page, 'Ana')).toHaveAttribute('title', /heavy cover: /);
  expect(await keysShown(page)).toEqual(['5', '6', '8']);
  await page.keyboard.press('7');
  await pass(page);
  await expect(page.getByRole('alert')).toHaveText('Take cover: No better cover in reach.');
  // The keys work whichever list shows.
  await page.keyboard.press('1');
  await pass(page);
  await expect(ordersOf(page, 'Bex')).toBeVisible();
  // Pressing another of the crew has them act.
  await figure(page, 'Ana').click();
  await pass(page);
  await expect(ordersOf(page, 'Ana')).toBeVisible();
  await expect(card(page, 'Ana')).toHaveAttribute('aria-pressed', 'true');
});

test('goes round the targets with T, and opens More with M', async ({ page }) => {
  await skirmish(page, [ANA], KILLERS);
  for (const n of [2, 3, 1]) {
    await page.keyboard.press('t');
    await pass(page);
    await expect(picked(page)).toContainText(`${FOE} ${n}`);
  }
  // From another list T comes back to the one aimed at, and only then goes on.
  await page.keyboard.press('t');
  await own(page);
  await expect(foeCard(page)).toHaveAttribute('aria-pressed', 'false');
  for (const n of [2, 3]) {
    await page.keyboard.press('t');
    await pass(page);
    await expect(foeCard(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(foeCard(page)).toContainText(`${FOE} ${n}`);
  }
  await page.keyboard.press('m');
  const window = page.getByRole('dialog', { name: 'More orders' });
  await expect(window).toBeVisible();
  // It owns the keyboard while it is open.
  await page.keyboard.press('1');
  await pass(page);
  expect((await logText(page)).join()).not.toMatch(/Ana (hits|misses)/);
  await page.keyboard.press('Escape');
  await expect(window).toHaveCount(0);
});

test('reloads with R before the gun is empty, and says why when it can’t', async ({ page }) => {
  const rounds = { kind: 'gear', id: 'ammunition-per-round', quantity: 50 };
  const loaded = { ...ANA, maxHp: 90, hp: 90, inventory: [...ANA.inventory, rounds] };
  await skirmish(page, [loaded], KILLERS);
  await page.keyboard.press('r');
  await pass(page);
  await expect(page.getByRole('alert')).toHaveText('Reload: Nothing to reload.');
  await page.keyboard.press('1');
  await pass(page);
  await page.keyboard.press('r');
  await pass(page);
  await expect(page.getByRole('alert')).toHaveText('Reload: The Main action is spent.');
  await button(page, 'End turn').click();
  await pass(page, 500);
  await expect(button(page, /^Reload:/)).toHaveCount(0);
  await page.keyboard.press('r');
  await pass(page);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect((await logText(page)).join()).toMatch(/Ana reloads/);
});

test('names an order in full, with why it can’t be given', async ({ page }) => {
  await skirmish(page, [ANA], KILLERS);
  await own(page);
  const move = button(page, /^Move in:/);
  await expect(move).toHaveAccessibleName('Move in: to melee range, uses Move');
  await button(page, /^Total defense:/).click();
  await pass(page);
  await wait(page).click();
  await own(page);
  await button(page, /^Take cover:/).click();
  await pass(page);
  await expect(move).toBeDisabled();
  await expect(move).toHaveAccessibleName(
    'Move in: to melee range, uses Main, No action left to move with.',
  );
});

test('opens hacking at the machine that is picked', async ({ page }) => {
  await openFight(page, 'machines', [JIN, MAXINE]);
  await figure(page, 'Feral Roach 21').click();
  await more(page);
  await expect(page.getByRole('tab', { name: 'Hack', selected: true })).toBeVisible();
  await expect(
    page.getByRole('combobox', { name: 'Machine' }).locator('option:checked'),
  ).toHaveText(/^Feral Roach/);
});

test('offers a dying friend first aid', async ({ page }) => {
  await openFight(page, 'crowd', []);
  await page
    .getByRole('region', { name: 'Your crew' })
    .getByTitle(/mortally wounded/)
    .click();
  await expect(orders(page)).toHaveCount(1);
  await button(page, /^First aid:/).click();
  await expect(page.getByRole('region', { name: 'Fight log' })).toContainText(/stabilize/);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('says to press End turn once Wait has stopped it', async ({ page }) => {
    await skirmish(page, [ANA]);
    await own(page);
    await button(page, /^Total defense:/).tap();
    await pass(page);
    await expect(page.locator('.battle-note')).toHaveText(
      'Everyone has acted. The turn is ending.',
    );
    await wait(page).tap();
    await pass(page);
    await expect(page.locator('.battle-note')).toHaveText(
      'Everyone has acted. End turn when ready.',
    );
  });
});

/** Everyone the scene shows by name, and the crowds behind "+N more", turned through to the end. */
async function everyone(page: Page): Promise<Set<string>> {
  const seen = new Set<string>();
  for (let n = 0; n < 9; n++) {
    for (const f of await page.locator('.foot-fighter').all())
      seen.add((await f.getAttribute('aria-label')) ?? '');
    for (const b of await page.locator('.foot-more-here').all()) await b.click();
  }
  return seen;
}

/** Plates and buttons that lie over one another, or are too small for a finger. */
const crowding = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const boxes = [
      ...document.querySelectorAll('.foot-plate, .foot-more-here, .foot-free-tag'),
    ].map((el) => [el.textContent, el.getBoundingClientRect()] as const);
    boxes.forEach(([a, r], i) =>
      boxes.slice(i + 1).forEach(([b, q]) => {
        const over = r.left < q.right - 1 && q.left < r.right - 1;
        if (over && r.top < q.bottom - 1 && q.top < r.bottom - 1) found.push(`${a} over ${b}`);
      }),
    );
    for (const el of document.querySelectorAll('.foot-screen button')) {
      const { width, height } = el.getBoundingClientRect();
      if (width > 0 && (width < 24 || height < 24)) found.push(`${el.className} is tiny`);
    }
    return found;
  });

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 1024, height: 640 },
  { width: 390, height: 844, phone: true },
  { width: 320, height: 568, phone: true },
  { width: 844, height: 390, phone: true },
  { width: 667, height: 375, phone: true },
];
for (const { width, height, phone = false } of SIZES)
  for (const large of [false, true])
    test(`fits a crowded fight at ${width}x${height}, ${large ? 'large' : 'normal'} text`, async ({
      browser,
    }) => {
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: phone,
        isMobile: phone,
      });
      if (large) await largeText(page);
      await openFight(page, 'crowd', [], true);
      expect(await crowding(page)).toEqual([]);
      await expectNoScroll(page, 'the crowd');
      // Whoever acts and whoever is aimed at always show.
      await expect(page.locator('.foot-acting')).toHaveCount(1);
      await expect(page.locator('.foot-target')).toHaveCount(1);
      await own(page);
      await expectNoScroll(page, 'their own orders');
      await more(page);
      await expectNoScroll(page, 'More');
      await page.keyboard.press('Escape');
      expect((await everyone(page)).size).toBe(18);
      await button(page, 'End turn').click();
      await expect(page.getByRole('region', { name: "Foes' turn" })).toBeVisible();
      expect(await crowding(page)).toEqual([]);
      await expectNoScroll(page, 'the foes’ turn');
      await page.close();
    });

for (const { name, width, height, phone } of [
  { name: 'desktop', width: 1280, height: 800, phone: false },
  { name: 'phone-upright', width: 390, height: 844, phone: true },
  { name: 'phone-sideways', width: 844, height: 390, phone: true },
])
  test(`looks right with a crowd on a ${name}`, async ({ browser }) => {
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: phone,
      isMobile: phone,
    });
    await openFight(page, 'crowd', []);
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`foot-fight-${name}.png`, { scale: 'css' });
    await page.close();
  });
