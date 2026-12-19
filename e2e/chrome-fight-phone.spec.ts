import { expect, test, type Page } from '@playwright/test';
import { ARMORY, JIN, MAXINE, TWELVE } from './chrome-fighters.ts';
import { openFight } from './fight-harness.ts';

// A Chrome fight on a phone: what it tells the player with the log behind a button, and its keys.
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const heard = (page: Page) => page.getByRole('log', { name: 'Latest in the fight' });
const note = (page: Page) => page.locator('.battle-note');
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
const held = (page: Page) =>
  page.getByRole('group', { name: 'Weapon' }).getByRole('button', { pressed: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** Presses a key where no control has focus, and tells whether the page took it. */
const takes = (page: Page, key: string) =>
  page.evaluate(
    (k) =>
      !document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }),
      ),
    key,
  );

test('reads out every line of a step, once, and shows the last two', async ({ page }) => {
  await openFight(page, 'waves', TWELVE);
  await expect(heard(page)).toHaveText(/^Initiative/);
  await expect(note(page)).toHaveText(/^Initiative/);
  await button(page, 'End turn').tap();
  await expect(heard(page)).toContainText('Reinforcements arrive: Gang Member 21');
  const told = await heard(page).getByRole('listitem').allTextContents();
  expect(told.length).toBeGreaterThan(2);
  await expect(note(page)).toHaveText(told.slice(-2).join(' '));
  expect(
    await note(page).evaluate(
      (el) => el.clientHeight / parseFloat(getComputedStyle(el).lineHeight),
    ),
  ).toBeCloseTo(2, 0);

  await button(page, 'Log').tap();
  const log = page.getByRole('region', { name: 'Fight log' });
  expect((await log.getByRole('listitem').allTextContents()).slice(-told.length)).toEqual(told);
  // Read, not followed: the unseen log has told it already.
  await expect(log.locator('[aria-live]')).toHaveCount(0);
  await button(page, 'Close').tap();

  await button(page, 'Auto-resolve').tap();
  await expect(page.getByRole('status')).toHaveText(/Victory\.|Defeat\./);
  await expect(log.getByRole('listitem').last()).toBeVisible();
  await expect(note(page)).toHaveCount(0);
  await expect(heard(page).getByRole('listitem').last()).toHaveText(
    (await log.getByRole('listitem').last().textContent()) ?? '',
  );
  await expect(page.locator('[role="log"]')).toHaveCount(1);
});

test('says in full why an order is refused', async ({ page }) => {
  await openFight(page, 'machines', [JIN]);
  await page.keyboard.press('1');
  await expect(heard(page)).toContainText('Jin Park');
  await tab(page, 'Hack').tap();
  await button(page, 'Hack (Main)').tap();
  const why = page.getByRole('alert');
  await expect(why).toHaveText('the Main action is spent');
  expect(
    await why.evaluate((el) => {
      const text = 'a long reason that takes more than the one line there is for it, '.repeat(3);
      el.textContent = text;
      return el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth;
    }),
  ).toBe(true);
});

test('takes the number keys once an order takes its own tab away', async ({ page }) => {
  await openFight(page, 'machines', [JIN]);
  await tab(page, 'Hack').tap();
  await page.getByRole('combobox', { name: 'Hack', exact: true }).selectOption('deactivate');
  await button(page, 'Hack (free)').tap();
  await expect(heard(page)).toContainText('Feral Roach 21');
  await expect(tab(page, 'Hack')).toHaveCount(0);
  await expect(tab(page, 'Combat')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('1');
  await expect(heard(page)).toContainText(/Jin Park (hits|misses) Gang Member 1/);
});

test('switches weapon by key where the weapons show, and gives orders on both tabs', async ({
  page,
}) => {
  await openFight(page, 'waves', TWELVE);
  await expect(held(page)).toHaveText('Heavy Pistol');
  expect(await takes(page, 'ArrowDown')).toBe(true);
  await expect(held(page)).toHaveText('Combat Rifle');
  await tab(page, 'Move').tap();
  expect(await takes(page, 'ArrowDown')).toBe(false);
  const cover = page.getByRole('button', { name: 'Take cover' });
  const key = await cover.locator('kbd').textContent();
  await page.keyboard.press(key ?? '');
  await expect(heard(page)).toContainText('Maxine Vandergelt');
  // Cover takes the Move alone, so the same hand is still acting.
  await button(page, 'Previous operator').tap();
  await button(page, 'Next operator').tap();
  await page.getByRole('button', { name: /^Maxine Vandergelt Main/ }).tap();
  await tab(page, 'Combat').tap();
  await expect(held(page)).toHaveText('Combat Rifle');
  await page.keyboard.press('1');
  await expect(heard(page)).toContainText(/Maxine Vandergelt (hits|misses) .* with Combat Rifle/);
});

test('keeps focus on the weapon picked as the row turns its page', async ({ page }) => {
  await openFight(page, 'waves', [ARMORY]);
  await held(page).focus();
  for (let n = 0; n < 5; n++) {
    await page.keyboard.press('ArrowDown');
    await expect(held(page)).toBeFocused();
  }
  // The arrow buttons keep it to themselves.
  await button(page, 'Next weapon').focus();
  await page.keyboard.press('ArrowDown');
  await expect(button(page, 'Next weapon')).toBeFocused();
});

test('reaches Cast after the choices it goes by', async ({ page }) => {
  await openFight(page, 'waves', [MAXINE]);
  await tab(page, 'Spells').tap();
  await page.getByRole('combobox', { name: 'Spell', exact: true }).selectOption('emotion');
  await page.getByRole('checkbox', { name: /^Wider fear/ }).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('checkbox', { name: /^Overcast/ })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Cast')).toBeFocused();
});

test('leaves Up and Down to the page with one weapon', async ({ page }) => {
  await openFight(page, 'waves', [{ ...JIN, inventory: [] }]);
  await expect(page.getByRole('button', { name: /^Unarmed Attack/ })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Weapon' })).toHaveCount(0);
  expect(await takes(page, 'ArrowUp')).toBe(false);
});

for (const [width, height] of [
  [844, 390],
  [667, 375],
] as const)
  test(`shows names, not tags, in a crowded fight at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openFight(page, 'waves', TWELVE);
    await button(page, 'End turn').tap();
    await button(page, 'End turn').tap();
    const last = page.getByRole('region', { name: 'Foes' }).getByRole('button').last();
    await expect(last).toContainText('Gang Member');
    await expect(last.getByText('Gang Member')).toBeVisible();
    await expect(page.locator('.battle-field .bf-token').first()).toBeHidden();
  });

test('plays a compact volley in sequence and keeps the last result with reduced motion', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openFight(page, 'waves', TWELVE);
  await button(page, 'End turn').tap();
  const volley = page.locator('.bf-chip .fx:has(.float + .float)').first();
  const first = volley.locator('.float').first();
  await expect(first).toHaveCSS('animation-name', 'compact-result');
  await expect(first).toHaveCSS('display', 'block');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(first).toBeHidden();
  await expect(volley.locator('.float:visible')).toHaveCount(1);
  await expect(volley.locator('.float').last()).toBeInViewport({ ratio: 1 });
});
