import { expect, test, type Page } from '@playwright/test';
import { ANA, BEX, TOUGH, button, logText, own, pass, skirmish } from './chrome-turns.ts';
import { openFight } from './fight-harness.ts';
import { TWELVE } from './chrome-fighters.ts';
import { SIZES, crowding } from './foot-crowding.ts';
import { expectNoScroll } from './no-scroll.ts';
import { largeText } from './settings.ts';

// Foes in a Chrome fight on foot show what they will do next (Sam's calls: Foe roles, Foe plans).
const KILLERS = { foe: TOUGH, count: '3' };
const foes = (page: Page) => page.getByRole('region', { name: 'Foes' });
const figure = (page: Page, name: string) => page.getByTitle(new RegExp(`^${name} ·`)).first();
const tag = (page: Page, name: string) => figure(page, name).locator('.foot-plan');
const foeCard = (page: Page) => page.locator('.foot-card-enemy');
const aim = (page: Page) => page.locator('.foot-threat');

/** Whose figure the mark lies on. */
const marked = (page: Page) =>
  page.evaluate(() => {
    const at = document.querySelector('.foot-threat-mark circle')?.getBoundingClientRect();
    if (!at) return null;
    const [x, y] = [at.x + at.width / 2, at.y + at.height / 2];
    const on = [...document.querySelectorAll('.foot-party')].find((el) => {
      const r = el.getBoundingClientRect();
      return x > r.left && x < r.right && y > r.top && y < r.bottom;
    });
    return on?.getAttribute('aria-label')?.split(' · ')[0] ?? null;
  });

test('shows each foe’s plan by its plate, and in full in the panel', async ({ page }) => {
  await openFight(page, 'crowd', []);
  // All but the spirit, which its summoner orders about, and the wreck.
  await expect(foes(page).locator('.foot-plan')).toHaveCount(8);
  await expect(tag(page, 'Orc Raider 1')).toHaveText('Rushing Ansel');
  await expect(tag(page, 'Orc Raider 1').locator('svg')).toBeVisible();
  await expect(tag(page, 'Cannibal Zombie 1')).toHaveText('Striking Ansel');
  await expect(figure(page, 'Orc Warboss 1')).toHaveAccessibleName(
    /leader, fights as a rusher · Rushing Ansel Morrow$/,
  );
  await expect(figure(page, 'Orc Warboss 1').locator('.foot-name svg')).toBeVisible();
  await expect(figure(page, 'Orc Raider 1').locator('.foot-name svg')).toHaveCount(0);
  await figure(page, 'Orc Warboss 1').click();
  await expect(foeCard(page)).toContainText('Rushing Ansel Morrow');
  await expect(foeCard(page)).toContainText('Leader, fights as a rusher');
  await figure(page, 'Orc Raider 1').click();
  await expect(foeCard(page)).toContainText('Rusher · close');
});

test('marks whom a foe means to attack when it is picked, pointed at, or in focus', async ({
  page,
}) => {
  await skirmish(page, [ANA, BEX], KILLERS);
  const killer = (n: number) => `Legendary Hired Killer ${n}`;
  const victim = async (n: number) =>
    / · Shooting (\S+) with /.exec(
      (await figure(page, killer(n)).getAttribute('title')) ?? '',
    )?.[1];
  await figure(page, killer(2)).click();
  await pass(page);
  await expect(aim(page)).toHaveCount(1);
  expect(await marked(page)).toBe(await victim(2));
  const line = () => page.locator('.foot-threat-line').getAttribute('d');
  const picked = await line();
  await figure(page, killer(3)).hover();
  await pass(page);
  expect(await marked(page)).toBe(await victim(3));
  expect(await line()).not.toBe(picked);
  await page.mouse.move(0, 0);
  await pass(page);
  expect(await line()).toBe(picked);
  await figure(page, killer(2)).focus();
  await page.keyboard.press('Tab');
  await pass(page);
  await expect(figure(page, killer(3))).toBeFocused();
  expect(await line()).not.toBe(picked);
});

test('shows a plan as off as soon as the crew spoils it, and the foe says so', async ({ page }) => {
  await openFight(page, 'crowd', []);
  await page
    .getByRole('group', { name: 'Acting' })
    .getByRole('button', { name: /^Ansel/ })
    .click();
  await own(page);
  await button(page, /^(Fall back|Move out|Move back):/).click();
  // A step away, and they still rush him.
  await expect(tag(page, 'Orc Raider 1')).toHaveText(/^Rushing/);
  await own(page);
  await button(page, /^(Fall back|Move out|Move back):/).click();
  await expect(tag(page, 'Orc Raider 1')).toHaveText('Rethinking');
  await figure(page, 'Orc Raider 1').click();
  await expect(foeCard(page)).toContainText(/Rethinking: Ansel Morrow /);
  await expect(aim(page)).toHaveCount(0);
  await button(page, 'End turn').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/round 2$/);
  expect((await logText(page)).join('\n')).toMatch(/Orc Raider 1 changes plans: Ansel Morrow /);
  // And everyone still up has a new one.
  await expect(tag(page, 'Orc Raider 1')).not.toHaveText('Rethinking');
});

test('drops each tag as the foes’ turn is told past it', async ({ page }) => {
  await skirmish(page, [{ ...ANA, maxHp: 90, hp: 90 } as typeof ANA], { ...KILLERS, told: true });
  const tags = foes(page).locator('.foot-plan');
  await expect(tags).toHaveCount(3);
  await button(page, 'End turn').click();
  await pass(page);
  const said = page.getByRole('region', { name: "Foes' turn" }).getByRole('status');
  for (const n of [1, 2, 3]) {
    await expect(said).toHaveText(new RegExp(`^Legendary Hired Killer ${n} `));
    await expect(tags).toHaveCount(4 - n);
    await expect(tag(page, `Legendary Hired Killer ${n}`)).toHaveText('Shooting Ana');
    await expect(aim(page)).toHaveCount(0);
    await pass(page, 1200);
  }
  await expect(tags).toHaveCount(3);
});

for (const { width, height, phone = false } of SIZES)
  for (const large of [false, true])
    test(`fits six crew against ten foes at ${width}x${height}, ${large ? 'large' : 'normal'} text`, async ({
      browser,
    }) => {
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: phone,
        isMobile: phone,
      });
      if (large) await largeText(page);
      await openFight(page, 'waves', TWELVE.slice(0, 6));
      await expect(foes(page).locator('.foot-plan').first()).toBeVisible();
      expect(await crowding(page)).toEqual([]);
      await expectNoScroll(page, 'ten foes');
      await page.close();
    });

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('shortens each tag to its icon and a name', async ({ page }) => {
    await openFight(page, 'crowd', []);
    await expect(tag(page, 'Orc Raider 1')).toHaveText('Ansel');
    await expect(tag(page, 'Orc Raider 1').locator('svg')).toBeVisible();
    await figure(page, 'Orc Raider 1').tap();
    await expect(foeCard(page)).toContainText('Rushing Ansel');
    await expect(aim(page)).toHaveCount(1);
  });
});
