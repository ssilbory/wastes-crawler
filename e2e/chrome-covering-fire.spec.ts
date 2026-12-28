import { expect, test, type Page } from '@playwright/test';
import { TWELVE } from './chrome-fighters.ts';
import {
  ANA,
  BEX,
  button,
  card,
  logText,
  more,
  ordersOf,
  own,
  pass,
  skirmish,
  stopClock,
} from './chrome-turns.ts';
import { openFight } from './fight-harness.ts';
import { SIZES, crowding } from './foot-crowding.ts';
import { expectFitsNow, expectNoScroll } from './no-scroll.ts';
import { largeText } from './settings.ts';

// Pinning foes and covering fire in a Chrome fight on foot, by the crew and on them (Sam's calls:
// Covering fire, Pin).
const GUNS = ['combat-rifle', 'automatic-rifle'].map((id) => ({
  ...{ kind: 'weapon', id, quantity: 1 },
}));
const GUNNER = { ...ANA, maxHp: 90, hp: 90, inventory: [ANA.inventory[0], ...GUNS] } as typeof ANA;
const CREW = [GUNNER, { ...BEX, maxHp: 90, hp: 90 }] as (typeof ANA)[];
const GANG = { foe: 'gang-member', count: '4' };
const figure = (page: Page, name: string) => page.getByTitle(new RegExp(`^${name} ·`)).first();
const chip = (page: Page, name: string) => figure(page, name).locator('.foot-chip-pinned');
const pinnedFoes = (page: Page) => page.locator('.foot-enemy .foot-chip-pinned');
const log = async (page: Page) => (await logText(page)).join('\n');
async function press(page: Page, key: string) {
  await page.keyboard.press(key);
  await pass(page);
}
/** Puts Ana behind the best cover there is, to brace on. */
const brace = (page: Page) => press(page, '7');
/** What the last step told, for a screen reader. */
const latest = (page: Page) => page.getByRole('log', { name: 'Latest in the fight' });
const said = (page: Page) => page.locator('.foot-told');

/** The fight of harness/fight.tsx with a foe to pin and one to rake, on a clock that stands still. */
async function openPins(page: Page, told = false) {
  await page.clock.install({ time: 0 });
  await openFight(page, 'pins', TWELVE.slice(0, 6), told);
  await stopClock(page);
}

test('pins a foe by mouse, with the chance shown first', async ({ page }) => {
  await skirmish(page, CREW, GANG);
  const pin = button(page, /^Pin:/);
  await expect(pin).toHaveAccessibleName(/3 rounds, no damage; \d+% it can’t move .*uses Main/);
  await expect(pin).toContainText(/\d+%/);
  await pin.click();
  await pass(page);
  expect(await log(page)).toMatch(/Ana (pins Gang Member 1 down|fires a burst over Gang Member 1)/);
  await expect(ordersOf(page, 'Bex')).toBeVisible();
});

test('pins with P until one is held, and tags it until its turn ends', async ({ page }) => {
  const pinners = ['Ana', 'Bex', 'Cal', 'Dot', 'Eve'].map((name) => ({
    ...{ ...GUNNER, id: name.toLowerCase(), name },
  }));
  await skirmish(page, pinners, GANG);
  for (const { name } of pinners) {
    await expect(ordersOf(page, name)).toBeVisible();
    await press(page, 'p');
    if (await pinnedFoes(page).count()) break;
  }
  await expect(chip(page, 'Gang Member 1')).toHaveText('Pinned');
  await expect(figure(page, 'Gang Member 1')).toHaveAccessibleName(/pinned down by /);
  await press(page, 'p');
  await expect(page.getByRole('alert')).toHaveText(/^Pin: Already pinned/);
  await button(page, 'End turn').click();
  await pass(page, 500);
  await expect(pinnedFoes(page)).toHaveCount(0);
});

test('lays covering fire by mouse, with who is caught and each chance', async ({ page }) => {
  await skirmish(page, CREW, GANG);
  await press(page, 'ArrowDown');
  await press(page, 'f');
  await expect(page.getByRole('alert')).toHaveText(/^Covering fire: Brace it behind cover first/);
  await brace(page);
  const rake = button(page, /^Covering fire:/);
  await expect(rake).toHaveAccessibleName(
    /close, 2 rounds, uses Main, \d+% to hit, ½ .*catches 4: \d+% Gang Member 1 to 4/,
  );
  await rake.click();
  await pass(page);
  const told = await log(page);
  expect(told).toContain('Ana rakes close range with Automatic Rifle.');
  for (const n of [1, 2, 3, 4])
    expect(told).toMatch(new RegExp(`Gang Member ${n} (gets down in time|is caught in it)`));
});

test('lays covering fire with F, and has every band in More', async ({ page }) => {
  await skirmish(page, CREW, GANG);
  await brace(page);
  await press(page, 'ArrowDown');
  await more(page, 'Team');
  const window = page.getByRole('dialog', { name: 'More orders' });
  await expect(window.getByRole('button', { name: /^Covering fire: close,/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await pass(page);
  await press(page, 'f');
  expect(await log(page)).toContain('Ana rakes close range with Automatic Rifle.');
});

test('shows a foe that means to pin and one that means to rake', async ({ page }) => {
  await openPins(page);
  const tag = (name: string) => figure(page, name).locator('.foot-plan');
  await expect(tag('Veteran Gang Gunman 51')).toHaveText(/^Pinning /);
  await expect(tag('VR Enforcer 1')).toHaveText('Raking close');
  await expect(tag('VR Enforcer 1').locator('svg')).toBeVisible();
  await expect(figure(page, 'VR Enforcer 1')).toHaveAccessibleName(
    /Covering fire at close range with /,
  );
  await figure(page, 'VR Enforcer 1').click();
  await expect(page.locator('.foot-card-enemy')).toContainText('Covering fire at close range');
});

test('tells a foe’s pin, and its rake as one beat with everyone in it', async ({ page }) => {
  await openPins(page, true);
  await button(page, 'End turn').click();
  await pass(page);
  let [pin, rake] = [false, false];
  for (let i = 0; i < 40 && (await said(page).count()) && !(pin && rake); i++) {
    const text = (await said(page).textContent()) ?? '';
    if (/ (pins .* down|fires a burst over)/.test(text)) pin = true;
    if (/VR Enforcer.* rakes close range/.test(text)) {
      rake = true;
      expect(await page.locator('.foot-damage').count()).toBeGreaterThan(1);
    }
    await pass(page, 1200);
  }
  expect({ pin, rake }).toEqual({ pin: true, rake: true });
});

test('says on the card that they are pinned, and offers no way to move', async ({ page }) => {
  await openPins(page);
  const pinned = page.locator('.foot-party .foot-tag-pinned');
  await expect(pinned).toHaveCount(3);
  await card(page, 'Jin').click();
  await pass(page);
  await expect(page.locator('.foot-self')).toContainText('Pinned: can’t move');
  await expect(page.locator('.foot-card').first()).toContainText('pinned down by Maxine');
  await expect(figure(page, 'Jin Park')).toHaveAccessibleName(
    /Pinned down by Veteran Gang Gunman 51/,
  );
  await own(page);
  await expect(button(page, /^(Fall back|Move out|Move back|Take cover):/)).toHaveCount(0);
  await press(page, '5');
  await expect(page.getByRole('alert')).toHaveText('Move in: Pinned down.');
});

for (const { width, height, phone = false } of SIZES)
  for (const large of [false, true])
    test(`fits pins and plans for them at ${width}x${height}, ${large ? 'large' : 'normal'} text`, async ({
      browser,
    }) => {
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: phone,
        isMobile: phone,
      });
      if (large) await largeText(page);
      await openFight(page, 'pins', TWELVE.slice(0, 6));
      await expect(page.locator('.foot-chip-pinned').first()).toBeVisible();
      expect(await crowding(page)).toEqual([]);
      await expectNoScroll(page, 'pins');
      await card(page, 'Jin').click();
      await expect(page.locator('.foot-self')).toContainText('Pinned');
      await expectNoScroll(page, 'one pinned');
      await card(page, 'Armory').click();
      const rake = page.getByRole('button', { name: /^Covering fire:/ });
      for (let i = 0; i < 20 && !(await rake.count()); i++) await page.keyboard.press('ArrowDown');
      await expect(rake).toHaveAccessibleName(/catches 9: 70% Gang Member 1 to 8/);
      await expectNoScroll(page, 'covering fire over a crowd');
      await page.close();
    });

for (const viewport of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
])
  test.describe(`on a phone ${viewport.width} wide`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('pins and lays covering fire by touch', async ({ page }) => {
      await skirmish(page, [GUNNER, { ...GUNNER, id: 'dot', name: 'Dot' }], GANG);
      await button(page, /^Pin:/).tap();
      await pass(page);
      await expect(latest(page)).toContainText(/Ana (pins|fires a burst over) Gang Member 1/);
      await expect(ordersOf(page, 'Dot')).toBeVisible();
      await brace(page);
      await press(page, 'ArrowDown');
      await expectFitsNow(page, 'covering fire to give');
      await button(page, /^Covering fire:/).tap();
      await pass(page);
      await expect(latest(page)).toContainText('Gang Member 4');
      expect(await crowding(page)).toEqual([]);
    });
  });
