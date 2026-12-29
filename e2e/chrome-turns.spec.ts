import { expect, test, type Page } from '@playwright/test';
import { JIN, seedRoster } from './chrome-fighters.ts';
import {
  ANA,
  BEX,
  CAL,
  WAIT,
  LONG,
  TOUGH,
  button,
  give,
  more,
  ordersOf,
  card,
  wait,
  round,
  logText,
  pass,
  stopClock,
  skirmish,
} from './chrome-turns.ts';
import { openFight } from './fight-harness.ts';

// How a Chrome fight goes from one operator to the next, and ends the turn once all have finished
// (Sam's ask, 2026-12-25).
/** Two riders in a car against two motorcycles; the first is at the wheel. */
async function roadFight(page: Page) {
  await page.clock.install({ time: 0 });
  await seedRoster(page, [ANA, BEX]);
  await page.goto('/#/chrome/skirmish/seed/road-2');
  await button(page, 'On the road').click();
  for (const { name } of [ANA, BEX]) await page.getByRole('checkbox', { name }).check();
  await page.getByRole('combobox', { name: 'Opening' }).selectOption('fight');
  await page.getByRole('combobox', { name: 'Starting range' }).selectOption('far');
  await button(page, 'Roll out').click();
  await round(page, 1);
  await stopClock(page);
}

test('moves on after a Main action, stays after a Move, and moves on after Done', async ({
  page,
}) => {
  await skirmish(page, [ANA, BEX, CAL], { foe: TOUGH });
  await expect(ordersOf(page, 'Ana')).toBeVisible();
  await give(page, 'Take cover');
  await pass(page);
  await expect(ordersOf(page, 'Ana')).toBeVisible();
  await page.keyboard.press('1');
  await pass(page);
  await expect(ordersOf(page, 'Bex')).toBeVisible();
  await expect(card(page, 'Ana')).toHaveAccessibleName(/finished$/);

  await button(page, 'Done').click();
  await pass(page);
  await expect(ordersOf(page, 'Cal')).toBeVisible();
  await expect(card(page, 'Bex')).toHaveAccessibleName(/finished$/);
  await expect(card(page, 'Cal')).not.toHaveAccessibleName(/finished$/);

  // Done is not binding: Bex can still act, and holds the turn up again until finished.
  await card(page, 'Bex').click();
  await give(page, 'Take cover');
  await pass(page);
  await expect(ordersOf(page, 'Bex')).toBeVisible();
  await expect(card(page, 'Bex')).not.toHaveAccessibleName(/finished$/);
  await page.keyboard.press('d');
  await pass(page);
  await expect(ordersOf(page, 'Cal')).toBeVisible();

  await pass(page, LONG);
  await round(page, 1);
  await page.keyboard.press('D');
  await pass(page);
  await expect(wait(page)).toBeVisible();
  await pass(page, WAIT);
  await round(page, 2);
  // The next round forgets who was done.
  await expect(card(page, 'Bex')).not.toHaveAccessibleName(/finished$/);
  await expect(ordersOf(page, 'Ana')).toBeVisible();
});

test('ends the turn at once when nothing is left to do', async ({ page }) => {
  await skirmish(page, [ANA]);
  await give(page, 'Take cover');
  await pass(page);
  await round(page, 1);
  await give(page, 'Total defense');
  await round(page, 2);
  await expect(wait(page)).toHaveCount(0);
  await pass(page, LONG);
  await round(page, 2);
});

test('ends the turn as End turn does, on the same dice', async ({ browser }) => {
  const logs: string[][] = [];
  for (const byHand of [true, false]) {
    const page = await browser.newPage();
    await skirmish(page, [ANA, BEX], { foe: TOUGH });
    for (const { name } of [ANA, BEX]) {
      await expect(ordersOf(page, name)).toBeVisible();
      await page.keyboard.press('1');
      await pass(page);
    }
    if (byHand) await button(page, 'End turn').click();
    else await pass(page, WAIT);
    await round(page, 2);
    logs.push(await logText(page));
    await page.close();
  }
  expect(logs[0]?.length).toBeGreaterThan(3);
  expect(logs[1]).toEqual(logs[0]);
});

test('goes nowhere on a refused order', async ({ page }) => {
  await page.clock.install({ time: 0 });
  await openFight(page, 'machines', [JIN]);
  await stopClock(page);
  await page.keyboard.press('1');
  await pass(page);
  await expect(wait(page)).toBeVisible();
  await more(page, 'Hack');
  await button(page, 'Hack (Main)').click();
  await pass(page, LONG);
  await expect(page.getByRole('alert')).toHaveText('the Main action is spent');
  await expect(ordersOf(page, 'Jin Park')).toBeVisible();
  await round(page, 1);
});

test('ends no turn when the last action wins the fight', async ({ page }) => {
  await skirmish(page, [ANA], { seed: 'last-3' });
  await page.keyboard.press('1');
  await expect(page.getByRole('status')).toHaveText('Victory.');
  const log = await logText(page);
  await pass(page, LONG);
  await round(page, 1);
  expect(await logText(page)).toEqual(log);
  await expect(wait(page)).toHaveCount(0);
});

test('ends the turn of a road fight once the driver and the gunner have acted', async ({
  page,
}) => {
  await roadFight(page);
  // The wheel took the driver's Main action, but the stunt is still to come.
  await expect(ordersOf(page, 'Ana')).toBeVisible();
  await button(page, 'Pull back from Motorcycle 1').click();
  await pass(page);
  await expect(ordersOf(page, 'Bex')).toBeVisible();
  await pass(page, LONG);
  await round(page, 1);
  await button(page, 'Done').click();
  await pass(page);
  await expect(wait(page)).toBeVisible();
  await pass(page, WAIT);
  await round(page, 2);
});

test('leaves the offer to drive away open, then ends the turn of whoever fights on', async ({
  page,
}) => {
  await page.clock.install({ time: 0 });
  await seedRoster(page, [ANA]);
  await page.goto('/#/chrome/skirmish/seed/exit-4');
  await button(page, 'On the road').click();
  await page.getByRole('checkbox', { name: 'Ana' }).check();
  await page.getByLabel('Who rides (1)').selectOption('npc:legendary-hired-killer');
  await page.getByLabel('Vehicles (1)').selectOption('1');
  await page.getByLabel('Opening').selectOption('fight');
  await button(page, 'Roll out').click();
  await button(page, 'Auto-resolve').click();
  const offer = page.getByRole('region', { name: 'Leave the fight' });
  await expect(offer).toBeVisible();
  await stopClock(page);
  const heading = page.getByRole('heading', { level: 1 });
  const before = await heading.textContent();
  await pass(page, LONG);
  await expect(offer).toBeVisible();
  await expect(heading).toHaveText(before ?? '');
  await button(page, 'Fight on').click();
  await pass(page, LONG);
  await expect(heading).toHaveText(before ?? '');
  await button(page, 'Drive to extreme range').click();
  await pass(page);
  await expect(wait(page)).toBeVisible();
  await pass(page, WAIT);
  await expect(heading).not.toHaveText(before ?? '');
});

test('keeps focus as the turn goes round', async ({ page }) => {
  await skirmish(page, [ANA, BEX, CAL], { foe: TOUGH });
  await button(page, /^Shoot: Rifle/).focus();
  await page.keyboard.press('Enter');
  await pass(page);
  await expect(ordersOf(page, 'Bex')).toBeFocused();
  await button(page, 'Done').focus();
  await page.keyboard.press('Enter');
  await pass(page);
  await expect(ordersOf(page, 'Cal')).toBeVisible();
  await expect(button(page, 'Done')).toBeFocused();
  await page.keyboard.press('Enter');
  await pass(page);
  await expect(wait(page)).toBeFocused();
  await pass(page, WAIT);
  await round(page, 2);
  await expect(button(page, 'Done')).toBeFocused();
});
