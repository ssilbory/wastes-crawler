import { expect, test, type Page } from '@playwright/test';
import { TWELVE } from './chrome-fighters.ts';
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
  skirmish,
} from './chrome-turns.ts';
import { openFight } from './fight-harness.ts';
import { SIZES, crowding } from './foot-crowding.ts';
import { expectFitsNow, expectNoScroll } from './no-scroll.ts';
import { largeText } from './settings.ts';

// The crew's team moves in a Chrome fight on foot (Sam's calls: Gang up, Shield a friend, Hold a
// shot, Mark).
const KILLERS = { foe: TOUGH, count: '3' };
const FOE = 'Legendary Hired Killer';
const able = (o: typeof ANA) => ({ ...o, maxHp: 90, hp: 90, skills: { ...o.skills, stab: 1 } });
const CREW = [able(ANA), able(BEX), able(CAL)] as (typeof ANA)[];
const figure = (page: Page, name: string) => page.getByTitle(new RegExp(`^${name} ·`)).first();
const team = (page: Page) => page.getByRole('list', { name: 'With the crew' });
const tag = (page: Page, name: string) => figure(page, name).locator('.foot-team-tag');
const chips = (page: Page, name: string) => figure(page, name).locator('.foot-chips');
const percent = async (page: Page, order: RegExp) =>
  Number(/(\d+)% to hit/.exec((await button(page, order).getAttribute('aria-label')) ?? '')?.[1]);
async function press(page: Page, key: string) {
  await page.keyboard.press(key);
  await pass(page);
}
const log = async (page: Page) => (await logText(page)).join('\n');

test('gangs up by mouse, and shows how the attack is made and what it will be', async ({
  page,
}) => {
  await skirmish(page, CREW, KILLERS);
  const alone = await percent(page, /^Shoot:/);
  await expect(button(page, /^Gang up:/)).toHaveAccessibleName(
    /one attacks, \+2 per helper, uses Main/,
  );
  await button(page, /^Gang up:/).click();
  await pass(page);
  await expect(tag(page, 'Ana')).toHaveText('Killer 1');
  await expect(figure(page, 'Ana')).toHaveAccessibleName(new RegExp(`Gang on ${FOE} 1`));
  await expect(chips(page, `${FOE} 1`)).toHaveText('1');
  await expect(figure(page, `${FOE} 1`)).toHaveAccessibleName(/gang of 1 on it: Ana/);
  // It is Bex's go, who sees what it will be with them in it.
  await expect(ordersOf(page, 'Bex')).toBeVisible();
  expect(await percent(page, /^Join gang: .*with Ana;/)).toBe(alone + 10);
  await button(page, /^Join gang:/).click();
  await pass(page);
  await expect(chips(page, `${FOE} 1`)).toHaveText('2');
  await expect(button(page, /^Gang attack:/)).toHaveAccessibleName(
    /with (Ana|Bex), uses Free, .* to hit, .*comes by itself as your turn ends/,
  );
  await button(page, /^Gang attack:/).click();
  await pass(page);
  expect(await log(page)).toMatch(new RegExp(`(Ana|Bex) (hits|misses) ${FOE} 1`));
  await expect(page.locator('.foot-chips')).toHaveCount(0);
});

test('makes the gang’s attack by itself as the turn ends, and the replay tells it', async ({
  page,
}) => {
  await skirmish(page, CREW, { ...KILLERS, told: true });
  await press(page, 'g');
  await expect(ordersOf(page, 'Bex')).toBeVisible();
  await press(page, 'g');
  await expect(chips(page, `${FOE} 1`)).toHaveText('2');
  await button(page, 'End turn').click();
  await pass(page);
  await expect(page.getByRole('status').filter({ hasText: 'gang up.' })).toHaveText(
    new RegExp(`^(Ana and Bex|Bex and Ana) gang up\\. (Ana|Bex) .*${FOE} 1`),
  );
});

test('marks with K, and the next friend to shoot has it', async ({ page }) => {
  await skirmish(page, CREW, KILLERS);
  const before = await percent(page, /^Shoot:/);
  await press(page, 'k');
  await expect(chips(page, `${FOE} 1`).locator('svg')).toHaveCount(1);
  await expect(figure(page, `${FOE} 1`)).toHaveAccessibleName(/marked by Ana/);
  // It's no help to Ana.
  expect(await percent(page, /^Shoot:/)).toBe(before);
  await press(page, '1');
  await expect(ordersOf(page, 'Bex')).toBeVisible();
  expect(await percent(page, /^Shoot:/)).toBe(before + 5);
  await press(page, '1');
  await expect(page.locator('.foot-chips')).toHaveCount(0);
});

test('shields a friend pressed on the scene, or with S', async ({ page }) => {
  await skirmish(page, CREW, KILLERS);
  await figure(page, 'Cal').click();
  await pass(page);
  await expect(button(page, 'Act as Cal')).toBeVisible();
  await button(page, /^Shield: takes blows for Cal, 1 at most/).click();
  await pass(page);
  await expect(tag(page, 'Ana')).toHaveText('Shielding Cal');
  await expect(tag(page, 'Cal')).toHaveText('Shielded by Ana');
  await expect(figure(page, 'Cal')).toHaveAccessibleName(/Shielded by Ana/);
  await figure(page, 'Bex').click();
  await expect(ordersOf(page, 'Bex')).toBeVisible();
  await figure(page, 'Ana').click();
  await press(page, 's');
  await expect(tag(page, 'Bex')).toHaveText('Shielding Ana');
  await button(page, 'End turn').click();
  await pass(page, 500);
  await expect(page.locator('.foot-team-tag')).toHaveCount(0);
});

test('holds a shot for a foe or for anyone, which the replay tells first', async ({ page }) => {
  await skirmish(page, CREW, { ...KILLERS, told: true });
  await figure(page, `${FOE} 2`).click();
  await press(page, 'h');
  await expect(tag(page, 'Ana')).toHaveText('Killer 2');
  await expect(ordersOf(page, 'Bex')).toBeVisible();
  await own(page);
  await button(page, /^Hold: Rifle, when a foe comes closer/).click();
  await pass(page);
  await expect(tag(page, 'Bex')).toHaveText('Holding fire');
  await button(page, 'End turn').click();
  await pass(page);
  const said = page.locator('.foot-told');
  await expect(said).toHaveText(new RegExp(`^${FOE} 1 `));
  await expect(tag(page, 'Ana')).toBeVisible();
  await pass(page, 1200);
  await expect(said).toHaveText(new RegExp(`^Ana was waiting for this\\. Ana .*${FOE} 2`));
  await pass(page, 1200);
  await expect(said).toHaveText(new RegExp(`^${FOE} 2 `));
  await button(page, 'Skip').click();
  await pass(page);
  await expect(ordersOf(page, 'Ana')).toBeVisible();
  expect(await logText(page)).toContain(`Ana was holding for this: ${FOE} 2 acts.`);
});

test('has every team move in More, and says why one can’t be made', async ({ page }) => {
  await skirmish(page, CREW, KILLERS);
  await more(page, 'Team');
  const window = page.getByRole('dialog', { name: 'More orders' });
  for (const name of ['Gang up', 'Mark', 'Hold for it', 'Hold for anyone', 'Shield'])
    await expect(
      window.getByRole('button', { name: new RegExp(`^${name}:`) }).first(),
    ).toBeVisible();
  await window.getByRole('button', { name: /^Mark:/ }).click();
  await pass(page);
  await expect(window).toHaveCount(0);
  await press(page, 'k');
  await expect(page.getByRole('alert')).toHaveText(/^Mark: /);
});

for (const { width, height, phone = false } of SIZES)
  for (const large of [false, true])
    test(`fits every team move in force at ${width}x${height}, ${large ? 'large' : 'normal'} text`, async ({
      browser,
    }) => {
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: phone,
        isMobile: phone,
      });
      if (large) await largeText(page);
      await openFight(page, 'teams', TWELVE.slice(0, 6));
      await expect(page.locator('.foot-chips > span').first()).toBeVisible();
      expect(await crowding(page)).toEqual([]);
      await expectNoScroll(page, 'team moves in force');
      await page.locator('.foot-self').click();
      await expectNoScroll(page, 'their own orders');
      await page.close();
    });

for (const viewport of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
])
  test.describe(`on a phone ${viewport.width} wide`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('makes each move by touch', async ({ page }) => {
      await skirmish(page, CREW, KILLERS);
      const tap = async (order: RegExp) => {
        await team(page).getByRole('button', { name: order }).tap();
        await pass(page);
      };
      await tap(/^Mark:/);
      await tap(/^Gang up:/);
      await expect(chips(page, `${FOE} 1`).locator('svg')).toHaveCount(2);
      await expect(tag(page, 'Ana').locator('svg')).toBeVisible();
      await figure(page, 'Bex').tap();
      await pass(page);
      if (await page.getByRole('button', { name: 'Act as Bex' }).count())
        await button(page, 'Act as Bex').tap();
      await expect(ordersOf(page, 'Bex')).toBeVisible();
      await figure(page, 'Cal').tap();
      await pass(page);
      await button(page, /^Shield:/).tap();
      await pass(page);
      await expect(tag(page, 'Cal')).toHaveText('Bex');
      await figure(page, `${FOE} 1`).tap();
      await pass(page);
      await tap(/^Join gang:/);
      await expect(chips(page, `${FOE} 1`)).toHaveText('2');
      await expect(ordersOf(page, 'Cal')).toBeVisible();
      await tap(/^Hold:/);
      await expect(figure(page, 'Cal')).toHaveAccessibleName(/Holding for .* to act, with Rifle/);
      expect(await crowding(page)).toEqual([]);
      await expectFitsNow(page, 'after the moves');
    });
  });
