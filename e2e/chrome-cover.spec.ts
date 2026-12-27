import { expect, test, type Page } from '@playwright/test';
import {
  ANA,
  BEX,
  CAL,
  TOUGH,
  button,
  logText,
  more,
  ordersOf,
  own,
  pass,
  round,
  skirmish,
} from './chrome-turns.ts';
import { expectFitsNow } from './no-scroll.ts';
import { largeText } from './settings.ts';

// Cover to stand behind in a Chrome fight on foot (Sam's calls: Cover spots): press a free piece, or
// take the best with 7.
/** One who outlasts a round of them. */
const STURDY = { ...ANA, maxHp: 90, hp: 90 };
const KILLERS = { foe: TOUGH, count: '3' };
const crew = (page: Page) => page.getByRole('region', { name: 'Your crew' });
const free = (page: Page) => crew(page).getByRole('button', { name: /cover: .*, free, at/ });
const figure = (page: Page, name: string) => page.getByTitle(new RegExp(`^${name} ·`)).first();
const orders = (page: Page) => page.locator('.battle-orders .foot-order');
const cover = (page: Page) => button(page, /^Take cover:/);

test('takes the free cover pressed, and leaves it on the next move', async ({ page }) => {
  await skirmish(page, [ANA, BEX], KILLERS);
  const heavy = free(page).filter({ hasText: '−4' }).first();
  const words = (await heavy.getAttribute('aria-label')) ?? '';
  const piece = /cover: (.*), free/.exec(words)?.[1] ?? '';
  await heavy.click();
  await pass(page);
  await expect(heavy).toHaveAttribute('aria-pressed', 'true');
  await expect(orders(page)).toHaveCount(1);
  await expect(cover(page)).toHaveAccessibleName(
    new RegExp(`^Take cover: ${piece}, heavy −4.*, uses Move$`),
  );
  await cover(page).click();
  await pass(page);
  expect((await logText(page)).at(-1)).toContain(`Ana takes cover behind the ${piece}`);
  await expect(figure(page, 'Ana')).toHaveAttribute('title', new RegExp(`heavy cover: ${piece}`));
  await expect(figure(page, 'Ana').locator('.foot-shield')).toHaveText('−4');
  // The foe aimed at is picked again, ready to be shot from there.
  await expect(button(page, /^Shoot:/)).toBeVisible();
  await page.keyboard.press('5');
  await pass(page);
  await expect(figure(page, 'Ana')).not.toHaveAttribute('title', /cover:/);
});

test('takes the best in reach with 7, and can’t press the foes’ or any with no move left', async ({
  page,
}) => {
  await skirmish(page, [ANA], KILLERS);
  const theirs = page.getByRole('region', { name: 'Foes' });
  await expect(theirs.getByRole('img', { name: /cover: .*, free, at/ }).first()).toBeVisible();
  await expect(theirs.getByRole('button', { name: /, free, at/ })).toHaveCount(0);
  await own(page);
  await expect(cover(page)).toHaveAccessibleName(/, heavy −4.*, uses Move$/);
  await page.keyboard.press('7');
  await pass(page);
  await expect(figure(page, 'Ana')).toHaveAttribute('title', /heavy cover: /);
  await page.keyboard.press('7');
  await pass(page);
  await expect(page.getByRole('alert')).toHaveText('Take cover: No better cover in reach.');
  await page.keyboard.press('8');
  await pass(page);
  await expect(free(page)).toHaveCount(0);
});

test('forgets the cover pressed once the turn ends', async ({ page }) => {
  await skirmish(page, [STURDY], KILLERS);
  await free(page).first().click();
  await pass(page);
  await expect(orders(page)).toHaveCount(1);
  await button(page, 'End turn').click();
  await pass(page);
  await round(page, 2);
  await expect(button(page, /^Shoot:/)).toBeVisible();
  await expect(crew(page).getByRole('button', { pressed: true, name: /free, at/ })).toHaveCount(0);
});

test('takes any cover from the keyboard, on the scene or from More', async ({ page }) => {
  await skirmish(page, [ANA, BEX, CAL], KILLERS);
  await free(page).first().focus();
  await page.keyboard.press('Enter');
  await pass(page);
  await page.keyboard.press('7');
  await pass(page);
  await expect(figure(page, 'Ana')).toHaveAttribute('title', / cover: /);
  await page.keyboard.press('ArrowRight');
  await expect(ordersOf(page, 'Bex')).toBeVisible();
  await more(page, 'Cover');
  const listed = page.getByRole('dialog', { name: 'More orders' }).locator('.foot-order');
  const light = listed.filter({ hasText: 'light −2' }).first();
  await light.focus();
  await page.keyboard.press('Enter');
  await pass(page);
  await expect(figure(page, 'Bex')).toHaveAttribute('title', /light cover: /);
  await expect(figure(page, 'Bex').locator('.foot-shield')).toHaveText('−2');
});

const SIZES = [
  [1440, 900],
  [1280, 800],
  [1024, 640],
  [390, 844],
  [320, 568],
  [844, 390],
  [667, 375],
] as const;
for (const [width, height] of SIZES)
  for (const large of [false, true])
    test(`fits cover and its orders at ${width}x${height}, ${large ? 'large' : 'normal'} text`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      if (large) await largeText(page);
      await skirmish(page, [ANA, BEX, CAL], { ...KILLERS, band: 'melee' });
      const fits = async (where: string) => {
        for (let n = 0; n < 3; n++) await pass(page, 20);
        await expectFitsNow(page, where);
      };
      await fits('free cover');
      // The longest it gets: with a warning of the blows on the way.
      await own(page);
      await expect(cover(page)).toHaveAccessibleName(/foes in melee strike as you go/);
      await fits('their own orders');
      if (await free(page).count()) {
        await free(page).first().click();
        await fits('a spot picked');
      }
      await more(page, 'Cover');
      await fits('More');
      await page.keyboard.press('Escape');
      await page.keyboard.press('7');
      await fits('someone in cover');
    });
