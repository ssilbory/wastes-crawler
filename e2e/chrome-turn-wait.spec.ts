import { expect, test, type Page } from '@playwright/test';
import { ARMORY, MAXINE, seedRoster, TWELVE } from './chrome-fighters.ts';
import {
  ANA,
  WAIT,
  LONG,
  button,
  give,
  card,
  wait,
  round,
  pass,
  stopClock,
  skirmish,
} from './chrome-turns.ts';
import { expectFitsNow } from './no-scroll.ts';
import { largeText } from './settings.ts';

// The wait before a finished turn ends by itself in a Chrome fight, and what stops it (Sam's ask,
// 2026-12-25).
/** The fit check, with the clock moved on by the frames a page takes to be measured and cut. */
async function fits(page: Page, where: string) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  for (let n = 0; n < 3; n++) await pass(page, 20);
  await expectFitsNow(page, where);
}

test('waits before it ends a turn with a Move left, and says so once', async ({ page }) => {
  await skirmish(page, [ANA]);
  await give(page, 'Total defense');
  await pass(page);
  await expect(wait(page)).toBeVisible();
  await expect(page.locator('.battle-note')).toContainText('Everyone has acted');
  const told = page.locator('.turn-row [aria-live="polite"]');
  await expect(told).toHaveText('Everyone has acted. The turn is about to end. Wait stops it.');
  await pass(page, WAIT - 200);
  await round(page, 1);
  await expect(told).toHaveText('Everyone has acted. The turn is about to end. Wait stops it.');
  await pass(page, 200);
  await round(page, 2);
  await expect(told).toHaveText('');
  await pass(page, LONG);
  await round(page, 2);
});

for (const press of ['key', 'button', 'Enter', 'Space'] as const)
  test(`stops for the turn on Wait by ${press}, and End turn ends it`, async ({ page }) => {
    await skirmish(page, [ANA]);
    await give(page, 'Total defense');
    await pass(page);
    if (press === 'key') await page.keyboard.press('w');
    else if (press === 'button') await wait(page).click();
    else {
      await wait(page).focus();
      await page.keyboard.press(press);
    }
    await pass(page);
    await expect(page.locator('.battle-note')).toContainText('End turn when ready');
    await pass(page, LONG);
    await round(page, 1);
    // The Move is still there to use, and nothing ends by itself after it.
    await give(page, 'Take cover');
    await pass(page, LONG);
    await round(page, 1);
    await button(page, 'End turn').click();
    await round(page, 2);
    // The next turn waits as usual.
    await pass(page, 500);
    await give(page, 'Total defense');
    await pass(page);
    await expect(wait(page)).toBeVisible();
  });

const DISTRACTIONS: Record<string, (page: Page) => Promise<unknown>> = {
  'picks an operator': (page) => card(page, 'Armory').click(),
  'flips through the crew': (page) => page.keyboard.press('ArrowRight'),
  'switches weapon': (page) => button(page, 'Next weapon').click(),
  'picks a target': (page) => button(page, /^Gang Member 2 ·/).click(),
  'opens More': (page) => page.keyboard.press('m'),
  'opens the keys': (page) => page.keyboard.press('?'),
  'scrolls the log': async (page) => {
    await page.getByRole('region', { name: 'Fight log' }).hover();
    await page.mouse.wheel(0, -40);
  },
};
for (const [what, act] of Object.entries(DISTRACTIONS))
  test(`holds the end of the turn while the player ${what}`, async ({ page }) => {
    await skirmish(page, [ARMORY, MAXINE], { foe: 'gang-member', count: '4', band: 'far' });
    for (let n = 0; n < 2; n++) {
      await page.keyboard.press('d');
      await pass(page);
    }
    await expect(wait(page)).toBeVisible();
    await act(page);
    await expect(wait(page)).toHaveCount(0);
    await pass(page, LONG);
    await round(page, 1);
    if (what.startsWith('opens')) await page.keyboard.press('Escape');
    await pass(page, LONG);
    await round(page, 1);
    // Done starts the wait again.
    await button(page, 'Done').click();
    await pass(page);
    await expect(wait(page)).toBeVisible();
    await pass(page, WAIT);
    await round(page, 2);
  });

test('holds the end of the turn while a dialog is open that no press opened', async ({ page }) => {
  await skirmish(page, [ANA]);
  await give(page, 'Total defense');
  await pass(page);
  await expect(wait(page)).toBeVisible();
  await page.evaluate(() => {
    const sheet = document.createElement('div');
    sheet.setAttribute('role', 'dialog');
    document.body.append(sheet);
  });
  await pass(page, WAIT);
  await expect(wait(page)).toHaveCount(0);
  await pass(page, LONG);
  await round(page, 1);
});

test('goes back to Done when a press on Wait slides off it', async ({ page }) => {
  await skirmish(page, [ANA, MAXINE]);
  for (let n = 0; n < 2; n++) {
    await page.keyboard.press('d');
    await pass(page);
  }
  await wait(page).hover();
  await page.mouse.down();
  await page.mouse.move(5, 400);
  await page.mouse.up();
  await pass(page);
  await expect(wait(page)).toHaveCount(0);
  await expect(button(page, 'Done')).toBeVisible();
});

test('starts no new wait on D while the turn is ending', async ({ page }) => {
  await skirmish(page, [ANA]);
  await give(page, 'Total defense');
  await pass(page);
  await page.keyboard.press('d');
  await pass(page);
  await expect(wait(page)).toHaveCount(0);
  await pass(page, LONG);
  await round(page, 1);
});

test.describe('on a tablet', () => {
  test.use({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true });
  test('says to end the turn after Wait, and no keys', async ({ page }) => {
    await skirmish(page, [ANA]);
    await expect(page.getByText(/^Keys: 1/)).toBeHidden();
    await give(page, 'Total defense');
    await pass(page);
    await expect(page.getByText('Everyone has acted. The turn is ending.')).toBeVisible();
    await wait(page).click();
    await pass(page);
    await expect(page.getByText('Everyone has acted. End turn when ready.')).toBeVisible();
    await fits(page, 'on a tablet');
  });
});

test('leaves Done with nothing to do once Wait is pressed', async ({ page }) => {
  await skirmish(page, [ANA, MAXINE]);
  for (let n = 0; n < 2; n++) {
    await page.keyboard.press('d');
    await pass(page);
  }
  await page.keyboard.press('w');
  await card(page, 'Ana').click();
  await page.keyboard.press('d');
  await pass(page);
  await expect(card(page, 'Ana')).toHaveAttribute('aria-pressed', 'true');
  await round(page, 1);
});

test('stops for the menu in a campaign fight', async ({ page }) => {
  await page.clock.install({ time: 0 });
  await seedRoster(page, [ANA]);
  // A fixed seed: three feral roaches wait at 8,12.
  await page.goto('/#/chrome/wastes/seed/road-1003');
  await page.getByRole('checkbox', { name: 'Ana' }).check();
  await button(page, 'Roll out').click();
  await page.locator('[data-hex="10,12"]').click();
  await button(page, 'Drive today only').click();
  await button(page, 'Fight on foot').click();
  await round(page, 1);
  await stopClock(page);
  await page.keyboard.press('d');
  await pass(page);
  await expect(wait(page)).toBeVisible();
  await button(page, 'Menu').click();
  await pass(page, LONG);
  await round(page, 1);
});

test('takes no second press for the next turn', async ({ page }) => {
  await skirmish(page, [ANA]);
  await button(page, 'End turn').dblclick({ force: true });
  await pass(page);
  await round(page, 2);
  await pass(page, 500);

  await button(page, 'End turn').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await pass(page);
  await round(page, 3);
  await pass(page, 500);

  // End turn pressed just as the turn ends by itself.
  await give(page, 'Total defense');
  await pass(page);
  await pass(page, WAIT);
  await round(page, 4);
  await button(page, 'End turn').click({ force: true });
  await pass(page);
  await round(page, 4);
  await expect(card(page, 'Ana')).not.toHaveAccessibleName(/finished$/);
});

test('plays on no further with a key held down', async ({ page }) => {
  await skirmish(page, [ANA]);
  await button(page, 'End turn').focus();
  for (let n = 0; n < 6; n++) {
    await page.keyboard.down('Enter');
    await pass(page, 500);
  }
  await page.keyboard.up('Enter');
  await round(page, 2);
  await page.getByRole('heading', { level: 1 }).click();
  for (let n = 0; n < 6; n++) {
    await page.keyboard.down('d');
    await pass(page, 100);
  }
  await page.keyboard.up('d');
  await expect(wait(page)).toBeVisible();
  await round(page, 2);
});

for (const large of [false, true])
  for (const [width, height] of [
    [1440, 900],
    [1024, 640],
    [390, 844],
    [320, 568],
    [844, 390],
    [667, 375],
  ] as const)
    test(`moves nothing as Wait takes Done's place at ${width}x${height}, ${large ? 'large' : 'normal'} text`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      if (large) await largeText(page);
      await skirmish(page, TWELVE.slice(1, 5), { foe: 'gang-member', count: '4', band: 'far' });
      const places = () =>
        page.evaluate(() =>
          ['.turn-next', '.pick-line', '.foot-scene', '.battle-orders', '.battle-bar'].map((s) => {
            const {
              x,
              y,
              width: w,
              height: h,
            } = (document.querySelector(s) as Element).getBoundingClientRect();
            return [s, x, y, w, h].join(' ');
          }),
        );
      await fits(page, 'with Done');
      for (let n = 0; n < 3; n++) {
        await page.keyboard.press('d');
        await pass(page);
      }
      const before = await places();
      await page.keyboard.press('d');
      await pass(page);
      await expect(wait(page)).toBeVisible();
      expect(await places()).toEqual(before);
      await fits(page, 'with Wait');
      const cut = await wait(page).evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(cut).toBeLessThanOrEqual(0);
    });
