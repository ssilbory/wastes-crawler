import { expect, test, type Page } from '@playwright/test';
import {
  ANA,
  BEX,
  LONG,
  TOUGH,
  WAIT,
  button,
  ordersOf,
  pass,
  round,
  skirmish,
} from './chrome-turns.ts';
import { withSettings } from './settings.ts';

// The end of the crew's turn in a Chrome fight on foot: the foes' told one attack at a time (Sam's
// call, 2026-12-26), the crew's last shot, and where focus goes.
const KILLERS = { foe: TOUGH, count: '3' };
const figure = (page: Page, name: string) => page.getByTitle(new RegExp(`^${name} ·`)).first();
const telling = (page: Page) => page.getByRole('region', { name: "Foes' turn" });
/** What one attack shows for at the normal speed. */
const BEAT = 1200;

test.describe('the foes’ turn', () => {
  async function foesTurn(page: Page) {
    await withSettings(page, { combatSpeed: 'normal' });
    await skirmish(page, [ANA, BEX], KILLERS);
    await button(page, 'End turn').click();
    await pass(page);
  }

  test('is told one attack at a time, then the crew acts', async ({ page }) => {
    await foesTurn(page);
    await expect(telling(page)).toContainText('Foes’ turn, 1 of ');
    const said = telling(page).getByRole('status');
    await expect(said).toHaveText(/^Legendary Hired Killer 1 .*(Ana|Bex)/);
    await expect(page.locator('.foot-damage')).toBeVisible();
    await expect(page.locator('.foot-turn-acting')).toHaveText(/Acting$/);
    await round(page, 1);
    await expect(button(page, 'End turn')).toHaveCount(0);
    const first = await telling(page).textContent();
    await pass(page, BEAT);
    await expect(telling(page)).not.toHaveText(first ?? '');
    await pass(page, LONG);
    await expect(telling(page)).toHaveCount(0);
    await round(page, 2);
  });

  test('leaves the crew’s last shot in the past', async ({ page }) => {
    await withSettings(page, { combatSpeed: 'normal' });
    await skirmish(page, [ANA, BEX], KILLERS);
    await page.keyboard.press('1');
    await pass(page);
    await expect(page.locator('.foot-lines')).toHaveCount(1);
    await button(page, 'End turn').click();
    await pass(page);
    await button(page, 'Skip').click();
    await pass(page);
    await expect(page.locator('.foot-lines')).toHaveCount(0);
  });

  test('counts hit points down as each blow lands, to what they are', async ({ page }) => {
    await foesTurn(page);
    const hp = async () => {
      const crew = page.getByRole('region', { name: 'Your crew' }).locator('.foot-hp');
      return (await crew.allTextContents()).map((t) => parseInt(t, 10)).reduce((a, b) => a + b, 0);
    };
    const seen = [await hp()];
    while (await telling(page).count()) {
      await pass(page, BEAT);
      seen.push(await hp());
    }
    expect(seen).toEqual([...seen].sort((a, b) => b - a));
    expect(seen.at(-1)).toBeLessThan(80);
  });

  for (const press of ['key', 'button', 'scene'] as const)
    test(`is skipped by a press of a ${press}, which does nothing else`, async ({ page }) => {
      await foesTurn(page);
      if (press === 'key') await page.keyboard.press('d');
      else if (press === 'button') await button(page, 'Skip').click();
      else await figure(page, 'Bex').click({ force: true });
      await pass(page);
      await expect(telling(page)).toHaveCount(0);
      await round(page, 2);
      await expect(
        page.getByRole('group', { name: 'Acting' }).getByRole('button', { pressed: true }),
      ).toHaveCount(1);
      await expect(page.locator('.pick-finished')).toHaveCount(0);
      // A second press just after was meant for it too.
      await page.keyboard.press('8');
      await pass(page);
      await expect(page.locator('.pick-finished')).toHaveCount(0);
    });

  test('is over at once with reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await foesTurn(page);
    await expect(telling(page)).toHaveCount(0);
    await round(page, 2);
  });

  test('is over at once at the instant speed', async ({ page }) => {
    await skirmish(page, [ANA, BEX], KILLERS);
    await button(page, 'End turn').click();
    await pass(page);
    await expect(telling(page)).toHaveCount(0);
    await round(page, 2);
  });
});

/** One who outlasts a few rounds. */
const STURDY = { ...ANA, maxHp: 90, hp: 90 };

test.describe('the crew’s last shot', () => {
  const shot = (page: Page) => page.locator('.foot-lines');
  /** Ana shoots, and Bex is still to act. */
  async function shoot(page: Page) {
    await skirmish(page, [STURDY, BEX], KILLERS);
    await page.keyboard.press('1');
    await pass(page);
    await expect(ordersOf(page, 'Bex')).toBeVisible();
    await expect(shot(page)).toHaveCount(1);
  }

  test('isn’t shown again as End turn ends the turn', async ({ page }) => {
    await shoot(page);
    await button(page, 'End turn').click();
    await pass(page);
    await round(page, 2);
    await expect(shot(page)).toHaveCount(0);
  });

  test('isn’t shown again as Done ends the turn', async ({ page }) => {
    await shoot(page);
    await page.keyboard.press('d');
    await pass(page, WAIT + 50);
    await round(page, 2);
    await expect(shot(page)).toHaveCount(0);
  });

  test('isn’t shown again as auto-resolve plays the fight out', async ({ page }) => {
    await shoot(page);
    await button(page, 'Auto-resolve').click();
    await pass(page);
    await expect(page.getByRole('status')).toHaveText(/Victory\.|Defeat\./);
    await expect(shot(page)).toHaveCount(0);
  });

  test('isn’t shown again in any round of auto-resolve', async ({ page }) => {
    await withSettings(page, { combatSpeed: 'normal' });
    await shoot(page);
    await button(page, 'Auto-resolve').click();
    for (const n of [2, 3]) {
      await round(page, n);
      await expect(shot(page)).toHaveCount(0);
      // A round's wait, which starts only a frame or so after it is drawn.
      await pass(page, BEAT / 2 + 200);
    }
  });

  /** Ana spends her Move and then her Main action, which ends the turn. */
  async function lastShot(page: Page) {
    await skirmish(page, [STURDY], { foe: TOUGH });
    await page.keyboard.press('7');
    await pass(page);
    await page.keyboard.press('1');
    await pass(page);
  }

  test('is shown once when it ends the turn itself', async ({ page }) => {
    await lastShot(page);
    await round(page, 2);
    await expect(shot(page)).toHaveCount(1);
    await pass(page, 500);
    await button(page, 'End turn').click();
    await pass(page);
    await round(page, 3);
    await expect(shot(page)).toHaveCount(0);
  });

  test('is told first when it ends the turn itself', async ({ page }) => {
    await withSettings(page, { combatSpeed: 'normal' });
    await lastShot(page);
    const ours = page.getByRole('region', { name: 'Your side' });
    await expect(ours.getByRole('status')).toHaveText(/^Ana .*Legendary Hired Killer 1/);
    await expect(shot(page)).toHaveCount(1);
    await pass(page, BEAT);
    await expect(ours).toHaveCount(0);
    await expect(telling(page)).toContainText('Foes’ turn, 1 of ');
    await pass(page, LONG);
    await round(page, 2);
    await expect(shot(page)).toHaveCount(0);
  });
});

test.describe('focus', () => {
  /** Those of whoever is still up. */
  const newOrders = (page: Page) => page.getByRole('region', { name: /'s orders$/ });
  /** The foes' turn, with End turn pressed by key. */
  async function endByKey(page: Page) {
    await withSettings(page, { combatSpeed: 'normal' });
    await skirmish(page, [ANA, BEX], KILLERS);
    await button(page, 'End turn').focus();
    await page.keyboard.press('Enter');
    await pass(page);
    await expect(telling(page)).toBeFocused();
  }

  test('goes to the new orders once the foes’ turn is told', async ({ page }) => {
    await endByKey(page);
    await pass(page, LONG);
    await expect(newOrders(page)).toBeFocused();
  });

  for (const press of ['key', 'button', 'ground'] as const)
    test(`goes to the new orders after a skip by ${press}`, async ({ page }) => {
      await endByKey(page);
      if (press === 'key') await page.keyboard.press('Enter');
      else if (press === 'button') await button(page, 'Skip').click();
      else
        await page.locator('.foot-scene canvas').click({ position: { x: 5, y: 5 }, force: true });
      await pass(page);
      await expect(newOrders(page)).toBeFocused();
    });

  test('is left to a window that is open', async ({ page }) => {
    await endByKey(page);
    await page.evaluate(() => {
      const sheet = document.createElement('div');
      sheet.setAttribute('role', 'dialog');
      document.body.append(sheet);
    });
    await pass(page, LONG);
    await expect(newOrders(page)).toBeVisible();
    await expect(page.locator('body')).toBeFocused();
  });

  test('goes back to More… as its window closes', async ({ page }) => {
    await skirmish(page, [ANA, BEX], KILLERS);
    const opener = button(page, /More…$/);
    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'More orders' })).toBeVisible();
    await page.keyboard.press('Escape');
    await pass(page);
    await expect(opener).toBeFocused();
  });
});
