import { expect, test, type Page } from '@playwright/test';
import { createRng } from '../src/rules/rng.ts';
import { WORLD_KEY } from './barrow.ts';
import { beginWith } from './inventory.ts';
import { FIVE_NOTICES } from './no-scroll-overlays.ts';
import { largeText } from './settings.ts';
import { audit } from './walk/audit.ts';

// Presentation F8a: where a full notice would cover a button, one line stands for them all.
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const line = (page: Page) => page.locator('.toast-line');
const opener = (page: Page) => page.locator('.toast-open');
const covered = async (page: Page) =>
  (await audit(page)).filter((p) => p.startsWith('covered by a notice'));

/** The last quarter of a day with nothing to eat: a night's camp strains everyone. */
const STARVING = `save.rng = ${JSON.stringify(createRng('a').state())};
  save.position = { col: 4, row: 8 }; save.quarter = 3; save.rations = 0;`;
const PAID = `for (const id of ['bandit-camp', 'surveyor'])
  save.quests[id] = { status: 'ready', step: 1, acceptedDay: 0 };`;

async function strain(page: Page) {
  await beginWith(page, `${STARVING} ${PAID}`);
  await button(page, 'Camp for the quarter').click();
}

const SIZES = [
  [320, 568, false],
  [320, 568, true],
  [568, 320, false],
  [568, 320, true],
  [667, 375, true],
  [1024, 576, false],
  [1280, 720, false],
  [1280, 720, true],
] as const;

for (const [width, height, large] of SIZES)
  test(`covers no button at ${width}x${height}, ${large ? 'large' : 'normal'} text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    if (large) await largeText(page);
    await strain(page);
    const one = async (where: string) => {
      expect(await covered(page), where).toEqual([]);
      expect((await line(page).boundingBox())?.height, where).toBeLessThanOrEqual(48);
      await expect(line(page), where).toHaveCount(1);
    };
    await expect(opener(page)).toHaveText(/^Strain: 6 members \+1/);
    await one('the map');
    // A window opened over the map is clear of it too.
    await button(page, 'Menu').click();
    await button(page, 'Quests').click();
    await one('a window');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /\(3,8\)/ }).click();
    await button(page, 'Hike for the quarter').click();
    await button(page, 'Visit Rubblegate').click();
    await one('the town');
    for (const reward of ['one reward', 'two rewards']) {
      await button(page, 'Collect the reward').first().click();
      await one(reward);
    }
    // The last to come, and how many more there are, all in the one line.
    await expect(opener(page)).toHaveText(/^Quest complete: .+, and 2 more/);
    await expect(page.locator('.toast-more')).toBeInViewport({ ratio: 1 });

    await opener(page).click();
    const all = page.locator('.toast-all .toast');
    await expect(all).toHaveCount(3);
    await expect(all.first()).toContainText('Lashana: +1 strain');
    await expect(page.locator('.toast-all')).toBeInViewport({ ratio: 1 });
    await opener(page).click();
    await expect(all).toHaveCount(0);
    for (const left of [2, 1, 0]) {
      await button(page, 'Dismiss').click();
      await expect(line(page)).toHaveCount(left ? 1 : 0);
    }
  });

test.describe('by touch', () => {
  test.use({ hasTouch: true, isMobile: true });

  test('leaves the town in reach under a tall party on a short phone', async ({ page }) => {
    await page.setViewportSize({ width: 568, height: 320 });
    await beginWith(
      page,
      `${PAID} for (const m of save.members.slice(1)) Object.assign(m, { sleepless: true, hungry: true });`,
    );
    await button(page, 'Visit Rubblegate').click();
    await button(page, 'Collect the reward').first().click();
    await expect(line(page)).toBeVisible();
    expect(await audit(page)).toEqual([]);
  });
});

test('opens and closes by keyboard, and is read out once', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await strain(page);
  const said = page.locator('.toast-spoken');
  await expect(said).toHaveAttribute('aria-live', 'polite');
  await expect(said).toContainText(/Gretar: \+1 strain\. Strain 1\/13\./);
  // Nothing else in it is live, so opening it repeats nothing.
  await expect(page.locator('.toasts [aria-live], .toasts [role="status"]')).toHaveCount(0);
  await opener(page).focus();
  await page.keyboard.press('Enter');
  await expect(opener(page)).toHaveAttribute('aria-expanded', 'true');
  // The list is a log, so the keyboard can scroll it, then its buttons.
  const all = page.getByRole('group', { name: 'Notices', exact: true });
  await expect(all).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(all).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.locator('.toasts')).toHaveCount(0);
  // The last one's gone, so the button pressed before it has the keyboard again.
  await expect(button(page, 'Camp for the quarter')).toBeFocused();
});

test('hands the keyboard to the menu when what had it is gone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await strain(page);
  await opener(page).focus();
  await button(page, 'Camp for the quarter').evaluate((el) => el.remove());
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.locator('.toasts')).toHaveCount(0);
  await expect(button(page, 'Menu')).toBeFocused();
});

/** In town with three notices up, the keyboard on Back to the map. */
async function three(page: Page) {
  await strain(page);
  await page.getByRole('button', { name: /\(3,8\)/ }).click();
  await button(page, 'Hike for the quarter').click();
  await button(page, 'Visit Rubblegate').click();
  for (let i = 0; i < 2; i++) await button(page, 'Collect the reward').first().click();
  await button(page, 'Back to the map').focus();
}
/** Tabs into the notices, from wherever the keyboard is. */
async function tabTo(page: Page, what: string) {
  const there = page.locator(what).first();
  for (let i = 0; i < 80; i++) {
    if (await there.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Tab never reached ${what}`);
}

for (const [where, target] of [
  ['the line', '.toast-line .toast-close'],
  ['the open list', '.toast-all .toast-close'],
] as const)
  test(`keeps the keyboard's place as notices are closed from ${where}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await three(page);
    const back = button(page, 'Back to the map');
    // Straight from the button, so it is what had the focus before.
    await opener(page).evaluate((el) => (el as HTMLElement).focus());
    if (where === 'the open list') await page.keyboard.press('Enter');
    for (const left of [2, 1]) {
      await tabTo(page, target);
      await page.keyboard.press('Enter');
      await expect(page.locator('.toast-more')).toHaveCount(left - 1);
      await expect(opener(page)).toBeFocused();
    }
    await tabTo(page, target);
    await page.keyboard.press('Enter');
    await expect(page.locator('.toasts')).toHaveCount(0);
    await expect(back).toBeFocused();
  });

test('keeps the place in a roomy window, and moves it for no notice that runs out', async ({
  page,
}) => {
  await page.clock.install();
  await page.setViewportSize({ width: 1440, height: 900 });
  await three(page);
  const back = button(page, 'Back to the map');
  const notices = page.locator('.toasts .toast');
  await expect(notices).toHaveCount(3);
  await page.clock.runFor(11_000);
  await expect(notices).toHaveCount(1);
  await expect(back).toBeFocused();
  await notices.getByRole('button').evaluate((el) => (el as HTMLElement).focus());
  await page.keyboard.press('Enter');
  await expect(notices).toHaveCount(0);
  await expect(back).toBeFocused();
});

test('gives the place back when the notice that has it runs out', async ({ page }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 320, height: 568 });
  await beginWith(page, `${PAID} save.position = { col: 3, row: 8 };`);
  await button(page, 'Visit Rubblegate').click();
  await button(page, 'Collect the reward').first().click();
  const back = button(page, 'Back to the map');
  await back.focus();
  await opener(page).evaluate((el) => (el as HTMLElement).focus());
  await page.clock.runFor(11_000);
  await expect(line(page)).toHaveCount(0);
  await expect(back).toBeFocused();
});

test('scrolls by key underground, and only then leaves the party its keys', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await beginWith(
    page,
    `${FIVE_NOTICES} save.position = { col: 5, row: 10 }; save.visited.push('5,10');`,
  );
  await button(page, 'Camp for the quarter').click();
  await opener(page).click();
  await button(page, 'Enter The Old Barrow').evaluate((el) => (el as HTMLElement).click());
  await expect(page.getByRole('img', { name: 'Dungeon view' })).toBeVisible();
  const party = () =>
    page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').dungeon, WORLD_KEY);
  const all = page.locator('.toast-all');
  if (!(await all.count())) await opener(page).click();
  const start = await party();
  expect(start).toBeTruthy();
  const top = () => all.evaluate((el) => el.scrollTop);
  await all.focus();
  for (const key of ['ArrowDown', ' ', 'End']) {
    await all.evaluate((el) => (el.scrollTop = 0));
    await page.keyboard.press(key);
    await expect.poll(top, key).toBeGreaterThan(0);
  }
  for (const key of ['ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home']) await page.keyboard.press(key);
  expect(await party()).toEqual(start);
  await page.keyboard.press('Escape');
  await expect(all).toHaveCount(0);
  await page.keyboard.press('ArrowUp');
  await expect.poll(party).not.toEqual(start);
});

test('Escape closes the open list and nothing under it', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await strain(page);
  const list = page.locator('.toast-all');
  const open = async () => {
    await opener(page).evaluate((el) => (el as HTMLElement).focus());
    await page.keyboard.press('Enter');
    await expect(list).toBeVisible();
  };
  const closed = async () => {
    await page.keyboard.press('Escape');
    await expect(list).toHaveCount(0);
    await expect(opener(page)).toBeFocused();
  };
  // Over a window of the menu's, then over the menu itself.
  await button(page, 'Menu').click();
  await button(page, 'Quests').click();
  const quests = page.getByRole('dialog', { name: 'Quests' });
  await expect(quests).toBeVisible();
  await open();
  await closed();
  await expect(quests).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(quests).toHaveCount(0);
  await expect(line(page)).toBeVisible();

  await open();
  await button(page, 'Menu').focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('navigation', { name: 'Windows' });
  await expect(menu).toBeVisible();
  await opener(page).evaluate((el) => (el as HTMLElement).focus());
  await closed();
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
});

test('Escape closes the menu from the moment it shows', async ({ page }) => {
  await page.goto('/#/title');
  const menu = page.getByRole('navigation', { name: 'Sections' });
  await button(page, 'Menu').evaluate((el) => {
    new MutationObserver((_, seen) => {
      if (!document.querySelector('.app-menu-list')) return;
      seen.disconnect();
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      document.body.dataset.pressed = 'true';
    }).observe(document.body, { childList: true, subtree: true });
    (el as HTMLElement).click();
  });
  await expect(page.locator('body')).toHaveAttribute('data-pressed', 'true');
  await expect(menu).toHaveCount(0);
});

test('leaves a roomy window its full notices', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await strain(page);
  await expect(page.locator('.toasts .toast')).toBeVisible();
  await expect(line(page)).toHaveCount(0);
  await expect(page.locator('.toasts .toast')).toContainText('Gretar: +1 strain');
  expect(await covered(page)).toEqual([]);
});
