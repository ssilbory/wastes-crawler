import { expect, test, type Page } from '@playwright/test';
import { createRng } from '../src/rules/rng.ts';
import { editWorld, toScreen } from './campaign-saves.ts';
import { JIN, PLAIN, seedRoster } from './chrome-fighters.ts';
import { expectRoadLog, makeCamp } from './chrome-wastes-world.ts';

// Leaving the rig (docs/rules-adaptation.md, Chrome Wastes: Leaving the rig, Rig nights): some of
// the crew go on foot, the rest keep the parked rig, and the two meet again at it.
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });
const hex = (page: Page, key: string) => page.locator(`[data-hex="${key}"]`);
const ROOK = { ...PLAIN, id: 'rook', name: 'Rook' };
/** Dice by which the party sleeps in peace and foes come at the rig. */
const FOES_AT_RIG = createRng(172).state();
/** Dice by which a siphoned wreck gives 2 or more fuel and the noise brings no one. */
const SIPHON = createRng(1).state();

/** Jin and Rook, four hexes of highway out of Gate Nine at 6,12, with a whole day ahead. */
async function onTheRoad(page: Page) {
  await seedRoster(page, [JIN, ROOK]);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Jin Park' }).check();
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await button(page, 'Roll out').click();
  await hex(page, '6,12').click();
  await button(page, 'Drive today only').click();
  await editWorld(page, 'w.steps = 0; w.encounter = null; w.stash.bullets = 90; w.rig.spare = 6;');
}

async function leave(page: Page, stays: string | null) {
  await button(page, 'Here').click();
  await page
    .getByRole('dialog', { name: 'Here' })
    .getByRole('button', { name: 'Leave the rig' })
    .click();
  const plan = page.getByRole('dialog', { name: 'Leave the rig' });
  if (stays) await plan.getByRole('checkbox', { name: stays }).check();
  return plan;
}

test('leaves the rig, walks, camps, fights at the rig, walks back, and gets in', async ({
  page,
}) => {
  await onTheRoad(page);
  const plan = await leave(page, 'Rook');
  // Bullets follow the even share until they are touched.
  const bullets = plan.getByRole('spinbutton', { name: 'Bullets' });
  await expect(bullets).toHaveValue('45');
  await plan.getByRole('button', { name: 'Bullets: more' }).click();
  await expect(bullets).toHaveValue('55');
  await bullets.fill('400');
  await bullets.blur();
  await expect(bullets).toHaveValue('90');
  await plan.getByRole('button', { name: 'Even share: 45' }).click();
  await expect(bullets).toHaveValue('45');
  await plan.getByRole('button', { name: 'Fuel: more' }).click();
  await expect(plan).toContainText('1 goes, 1 stays · 45 bullets · 1 fuel');
  await plan.getByRole('button', { name: 'Leave the rig' }).click();
  await expect(plan).toHaveCount(0);
  await expect(button(page, 'Here')).toBeFocused();

  const status = page.getByRole('region', { name: 'Status' });
  await expect(status).toContainText('45 bullets');
  await expect(status).toContainText('Fuel 1.0 carried');
  await expect(status).not.toContainText(/Rig \d/);
  await expect(hex(page, '6,12')).toHaveAccessibleName(/the rig is parked here/);
  await expect(page.getByRole('region', { name: 'Crew' })).toContainText('at the rig');

  await hex(page, '7,12').click();
  await button(page, 'Walk today only').click();
  await expect(status).toContainText('(7,12)');
  await expect(button(page, 'Back in the rig')).toHaveCount(0);

  await editWorld(page, 'w.rng = more;', FOES_AT_RIG);
  await makeCamp(page);
  const foes = page.getByRole('group', { name: 'Encounter' });
  await expect(foes).toContainText('At the parked rig, 6,12.');
  await expect(foes).toContainText(`Rook is there to fight. The party is away on foot at 7,12.`);
  await expect(status).toContainText('(6,12)');
  await expect(page.locator('[data-mark="7,12"] .chart-walkers')).toHaveCount(1);
  await expect(page.locator('[data-mark="6,12"] .chart-rig[data-parked]')).toHaveCount(1);
  await expect(page.locator('.chart-rig[data-chassis]:not([data-parked])')).toHaveCount(0);
  await foes
    .getByRole('button', { name: /^Fight/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: /^Fight at the rig, round/ })).toBeVisible();
  await button(page, 'Auto-resolve').click();
  await button(page, 'Back to the road').click();
  await expect(status).toContainText('(7,12)');

  const chip = button(page, /^Rig parked/);
  await expect(chip).toHaveAccessibleName('Rig parked · News from the rig');
  await chip.click();
  const rig = page.getByRole('dialog', { name: 'The parked rig' });
  await expect(rig).toContainText('1 hex, 0.5 days on foot');
  await expect(rig).toContainText('came at the rig in the night.');
  await expect(rig.getByRole('button', { name: 'Back in the rig' })).toBeDisabled();
  await expect(rig).toContainText('The rig is parked at 6,12: go back to it first.');
  await rig.getByRole('button', { name: 'Set course' }).click();
  await expect(rig).toHaveCount(0);
  await expect(chip).toHaveAccessibleName('Rig parked');
  await button(page, 'Walk today only').click();
  await expect(status).toContainText('(6,12)');
  await button(page, 'Back in the rig').click();
  await expect(chip).toHaveCount(0);
  await expect(status).toContainText(/Rig \d+\/\d+/);
  await expectRoadLog(page, 'The party is back at the rig.');
});

test('offers jerrycan fuel in tenths, as shown and as taken', async ({ page }) => {
  await onTheRoad(page);
  await editWorld(page, 'w.rig.spare = 1.25;');
  const plan = await leave(page, 'Rook');
  const fuel = plan.getByRole('spinbutton', { name: 'Fuel' });
  await fuel.fill('9');
  await fuel.blur();
  await expect(fuel).toHaveValue('1.2');
  await expect(plan.getByRole('group', { name: 'Fuel' })).toContainText('of 1.2');
  await expect(plan).toContainText('· 1.2 fuel');
  await plan.getByRole('button', { name: 'Leave the rig' }).click();
  await expect(page.getByRole('region', { name: 'Status' })).toContainText('Fuel 1.2 carried');
});

test('siphons a wreck on foot, up to what the party carries', async ({ page }) => {
  await onTheRoad(page);
  const plan = await leave(page, 'Rook');
  await expect(plan.getByRole('group', { name: 'Fuel' })).toContainText('of 2');
  await plan.getByRole('button', { name: 'Leave the rig' }).click();
  // With stock seed 7 the nearest wreck is at 7,10; these dice find 2 or more fuel and no foes.
  await editWorld(page, 'w.stockSeed = 7; w.position = { col: 7, row: 10 }; w.rng = more;', SIPHON);
  await button(page, 'Here').click();
  await page
    .getByRole('dialog', { name: 'Here' })
    .getByRole('button', { name: 'Siphon the wreck' })
    .click();
  await expectRoadLog(page, 'The party siphons 2 fuel from the wreck.');
  await expect(page.getByRole('region', { name: 'Status' })).toContainText('Fuel 2.0 carried');
  await button(page, 'Here').click();
  const here = page.getByRole('dialog', { name: 'Here' });
  await expect(here.getByRole('button', { name: 'Siphon the wreck' })).toHaveCount(0);
});

test('says once why each page needs the rig, and who is not there', async ({ page }) => {
  await onTheRoad(page);
  const plan = await leave(page, 'Rook');
  await plan.getByRole('checkbox', { name: 'Jin Park' }).check();
  await expect(plan).toContainText('Someone has to go.');
  await expect(plan.getByRole('button', { name: 'Leave the rig' })).toBeDisabled();
  await plan.getByRole('checkbox', { name: 'Jin Park' }).uncheck();
  await plan.getByRole('button', { name: 'Leave the rig' }).click();
  // Back to Gate Nine on foot, with the rig still out on the road.
  await editWorld(page, 'w.position = { col: 2, row: 12 };');
  await toScreen(page, /^Crew and rig/);
  const why = 'The rig is parked at 6,12: go back to it first.';
  await page.getByRole('tab', { name: 'Garage' }).click();
  await expect(page.getByText(why)).toHaveCount(1);
  await page.getByRole('tab', { name: 'Crew', exact: true }).click();
  await expect(page.getByRole('option', { name: new RegExp(`^Rook.*at the rig`) })).toBeVisible();
});

test('tells in a popup how play came back to the rig', async ({ page }) => {
  await onTheRoad(page);
  const plan = await leave(page, 'Rook');
  await plan.getByRole('button', { name: 'Leave the rig' }).click();
  await hex(page, '7,12').click();
  await button(page, 'Walk today only').click();
  await editWorld(
    page,
    `w.encounter = { entry: 0, count: 6, hostile: true, scouted: false, caught: false };
    Object.assign(w.crew.find((o) => o.name === 'Jin Park'), { hp: 1, worn: null });`,
  );
  await expect(page.getByRole('group', { name: 'Encounter' })).toContainText('come at the party');
  await page
    .getByRole('button', { name: /^Fight/ })
    .first()
    .click();
  await button(page, 'Back to the road').click();
  const told = page.getByRole('dialog', { name: /^The party (is lost|was beaten)$/ });
  await expect(told).toContainText('You play on from the rig at 6,12');
  await page.reload();
  await expect(told).toBeVisible();
  await told.getByRole('button', { name: 'Play on from the rig' }).click();
  await expect(told).toHaveCount(0);
  await expect(button(page, /^Rig parked/)).toHaveCount(0);
});
