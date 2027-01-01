import { expect, test, type Page } from '@playwright/test';
import { editWorld, garageView, openTab, toScreen } from './campaign-saves.ts';
import { pickRow } from './rows.ts';
import { JIN, PLAIN, seedRoster } from './chrome-fighters.ts';
import { expectRoadLog } from './chrome-wastes-world.ts';
import { expectNoScroll } from './no-scroll.ts';

// Refits (docs/rules-adaptation.md, Chrome Wastes: Refits): fittings and guns changed at a garage.
const button = (within: Page | ReturnType<Page['locator']>, name: string | RegExp) =>
  within.getByRole('button', { name, exact: typeof name === 'string' });
/** The rig at the city's gate, where no foes come, a car kept, and Rook with one gun to mount. */
const READY = `
  w.position = { col: 14, row: 12 };
  w.stash.scrap = 2000;
  w.fleet = [{ uid: 'vehicle-1', model: 'car', hp: 30, fuel: 5, fault: false, driver: null, riders: [], fittings: [], weapons: [], mods: [], backlog: {} }];
  w.crew.find((o) => o.name === 'Rook').inventory = [{ kind: 'weapon', id: 'combat-rifle', quantity: 1 }];
`;

async function start(page: Page) {
  await seedRoster(page, [JIN, { ...PLAIN, id: 'rook', name: 'Rook' }]);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Jin Park' }).check();
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await button(page, 'Roll out').click();
  await editWorld(page, READY);
}

async function fittings(page: Page) {
  await toScreen(page, /^Crew and rig/);
  await openTab(page, 'Garage');
  await garageView(page, 'Fittings');
}
const workOn = (page: Page, label: string) =>
  page.getByRole('combobox', { name: 'Vehicle to work on' }).selectOption({ label });
const option = (page: Page, name: RegExp) => page.getByRole('option', { name });

test('takes a fitting off the rig, fits it to a kept car, and sells a part', async ({ page }) => {
  await start(page);
  await fittings(page);
  const plate = await pickRow(page, /^On the rig: Ram Plate/);
  await expect(plate.getByLabel('Before and after')).toContainText('Mass14/14 → 12/14');
  await button(plate, 'Take it off').click();
  await expectRoadLog(page, 'The Ram Plate is with the crew’s parts.');

  await page.reload();
  await fittings(page);
  await expect(option(page, /^On the rig: Ram Plate/)).toHaveCount(0);
  await workOn(page, 'Car · towed');
  await button(await pickRow(page, /^In parts: Ram Plate/), 'Fit').click();
  await expectRoadLog(page, 'The Ram Plate is on the car.');
  const fitted = await pickRow(page, /^On the car: Ram Plate/);
  await button(fitted, 'Take it off').click();
  const part = await pickRow(page, /^In parts: Ram Plate/);
  await button(part, /^Sell · \$/).click();
  await button(part, /^Sell it for \$/).click();
  await expectRoadLog(page, /The garage buys the Ram Plate for \$\d+\./);
  await expect(option(page, /^In parts: Ram Plate/)).toHaveCount(0);

  // A shelf part that doesn't fit says so on its row and in full.
  await workOn(page, 'The rig');
  const armor = await pickRow(page, /^Buy: Armor Plating · \$[\d,]+ · 15 Mass is more than/);
  await expect(armor).toContainText('Can’t do it now: 15 Mass is more than the Truck');
  await expect(button(armor, 'Buy and fit')).toBeDisabled();
});

test('warns before the quarters go, a last gun is mounted, or a fitted car is sold', async ({
  page,
}) => {
  await start(page);
  await fittings(page);
  const quarters = await pickRow(page, /^On the rig: Living Quarters/);
  await button(quarters, 'Take it off').click();
  const warning = page.getByRole('dialog', { name: 'Take it off: Living Quarters' });
  await expect(warning).toContainText('maximum System Strain -2 each');
  await page.keyboard.press('Escape');
  await expect(warning).toHaveCount(0);
  await expect(button(quarters, 'Take it off')).toBeFocused();
  await button(quarters, 'Take it off').click();
  await button(warning, 'Take it off').click();
  await openTab(page, 'Rig');
  await expect(page.getByRole('region', { name: 'The rig' })).toContainText(
    'With no Living Quarters in the rig, everyone lives as a squatter',
  );

  await fittings(page);
  await workOn(page, 'Car · towed');
  const gun = await pickRow(page, /^Mount Rook’s Combat Rifle/);
  await button(gun, 'Mount it').click();
  const last = page.getByRole('dialog', { name: 'Mount it: Rook’s Combat Rifle' });
  await expect(last).toContainText('It’s Rook’s only gun.');
  await button(last, 'Mount it').click();
  await expect(option(page, /^On the car: Combat Rifle/)).toHaveCount(1);

  await garageView(page, 'Vehicles');
  const car = await pickRow(page, /^Car · /);
  await button(car, 'Sell vehicle: Car').click();
  const sale = page.getByRole('dialog', { name: 'Sell the Car' });
  await expect(sale).toContainText('Combat Rifle');
  await button(sale, 'Keep').click();
  await button(car, 'Fittings and guns: Car').click();
  await expect(option(page, /^On the car: Combat Rifle/)).toHaveCount(1);
});

test('warns before the Offroad Package goes, and drives slower without it', async ({ page }) => {
  await start(page);
  await fittings(page);
  const row = await pickRow(page, /^On the rig: Offroad Package/);
  await button(row, 'Take it off').click();
  const warning = page.getByRole('dialog', { name: 'Take it off: Offroad Package' });
  await expect(warning).toContainText('2 hexes a day off the highway, not 4');
  await button(warning, 'Take it off').click();
  await expectRoadLog(page, 'The Offroad Package is with the crew’s parts.');
  await openTab(page, 'Rig');
  await expect(page.getByRole('region', { name: 'The rig' })).toContainText(
    'With no Offroad Package, the rig covers 2 hexes a day',
  );
  await toScreen(page, /^Map/);
  await page.locator('[data-hex="14,13"]').click();
  await expect(page.locator('.wastes-hex-info')).toContainText('4 eighths of driving');
});

test('says why the garage can do nothing with a fight waiting at the parked rig', async ({
  page,
}) => {
  await start(page);
  await editWorld(
    page,
    `
    const [jin, rook] = w.crew;
    w.fleet[0].driver = jin.id;
    w.away = { rigAt: { col: 13, row: 12 }, stayed: [rook.id], vehicle: 'vehicle-1', bullets: 0, fuel: 0, nights: 0, lostRest: false, rigEncounter: null, finds: { scrap: 500 } };
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false, group: 'rig' };
  `,
  );
  await fittings(page);
  await workOn(page, 'Car · with the party');
  const panel = page.locator('.wastes-panel');
  for (const view of ['Fittings', 'Mods'] as const) {
    await garageView(page, view);
    await expect(panel.getByText('Deal with the encounter first.')).toBeVisible();
  }
});

test('tells a new game what a rig with no quarters means', async ({ page }) => {
  await seedRoster(page, [JIN]);
  await page.goto('/#/chrome/wastes/seed/road-1');
  const hint = page.getByText(/^With no Living Quarters in the rig/);
  await expect(hint).toHaveCount(0);
  const designer = page.getByRole('group', { name: 'The rig' });
  await designer.getByRole('combobox', { name: 'Chassis' }).selectOption('car');
  await expect(hint).toContainText('A Car can’t have them: they take a large vehicle.');
  await expect(page.getByText(/^With no Offroad Package/)).toContainText(
    'A Car can’t have one: it takes a large vehicle.',
  );
  const guns = designer.getByRole('combobox', { name: 'Gun mount 1' });
  await expect(guns.locator('option', { hasText: 'Rocket Launcher' })).toHaveCount(1);
  await expect(guns.locator('option', { hasText: /Grnd|Demo|Mine|Bow|Pistol/ })).toHaveCount(0);
});

for (const [width, height] of [
  [320, 568],
  [568, 320],
] as const)
  test(`keeps a warning on the screen at ${width}x${height}`, async ({ page }) => {
    await start(page);
    await page.setViewportSize({ width, height });
    await fittings(page);
    await expectNoScroll(page, 'the fittings');
    const rack = await pickRow(page, /^On the rig: Tool Rack/);
    await expectNoScroll(page, 'the Tool Rack’s row');
    await button(rack, 'Take it off').click();
    await expectNoScroll(page, 'the Tool Rack’s warning');
    await editWorld(page, "w.rig.design = { model: 'car', fittings: [], weapons: [] };");
    await toScreen(page, /^Crew and rig/);
    await openTab(page, 'Rig');
    await expectNoScroll(page, 'the rig sheet with no quarters or package');
  });
