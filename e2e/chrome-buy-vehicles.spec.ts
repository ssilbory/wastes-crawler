import { expect, test, type Page } from '@playwright/test';
import { editWorld, garageView, openTab, toScreen } from './campaign-saves.ts';
import { pickRow } from './rows.ts';
import { JIN, PLAIN, seedRoster } from './chrome-fighters.ts';
import { expectRoadLog } from './chrome-wastes-world.ts';
import { expectNoScroll } from './no-scroll.ts';

// Buying a new vehicle at a garage (docs/rules-adaptation.md, Chrome Wastes: Buying vehicles).
const button = (within: Page | ReturnType<Page['locator']>, name: string | RegExp) =>
  within.getByRole('button', { name, exact: typeof name === 'string' });
/** Two operators and the rig at Rustwater's garage, with scrap for a car or two. */
const READY = 'w.position = { col: 14, row: 12 }; w.stash.scrap = 2000;';
const CAR =
  "{ uid: 'vehicle-1', model: 'car', hp: 30, fuel: 5, fault: false, driver: null, riders: [], fittings: [], weapons: [], mods: [], backlog: {} }";

async function start(page: Page, world = '') {
  await seedRoster(page, [JIN, { ...PLAIN, id: 'rook', name: 'Rook' }]);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Jin Park' }).check();
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await button(page, 'Roll out').click();
  await editWorld(page, READY + world);
}

async function vehicles(page: Page) {
  await toScreen(page, /^Crew and rig/);
  await openTab(page, 'Garage');
  await garageView(page, 'Vehicles');
}
const option = (page: Page, name: RegExp) => page.getByRole('option', { name });

test('buys a car with none kept, gives it a driver, refits it, and drives off with it', async ({
  page,
}) => {
  await start(page);
  await vehicles(page);
  await expect(option(page, /^For sale: /)).toHaveText([
    'For sale: Motorcycle · $1,000',
    'For sale: Car · $5,000',
    'For sale: Truck · $7,500',
  ]);
  const sale = await pickRow(page, /^For sale: Car/);
  await expect(sale.getByLabel('Numbers: New Car')).toHaveText(
    'Speed0Armor6HP30Seats5Hardpoints1Power3Mass7Tank5 fuel',
  );
  await expect(sale).toContainText('New and bare: no fittings, guns, or mods.');
  await button(sale, 'Buy: New Car').click();
  await expectRoadLog(page, 'The crew buys a new car for $5000 in scrap.');

  // Its own row is picked, with its driver to choose.
  const row = option(page, /^Car · 30\/30 HP · towed/);
  await expect(row).toHaveAttribute('aria-selected', 'true');
  await expect(row).toBeFocused();
  const car = page.locator('.list-detail-pane:visible');
  const driver = car.getByRole('combobox', { name: 'Driver: Car' });
  await expect(driver).toBeInViewport();
  await driver.selectOption({ label: 'Rook' });
  await expectRoadLog(page, 'Rook drives the car.');

  await page.reload();
  await vehicles(page);
  const kept = await pickRow(page, /^Car · 30\/30 HP · driven/);
  await button(kept, 'Fittings and guns: Car').click();
  await button(await pickRow(page, /^Buy: Ram Plate/), 'Buy and fit').click();
  await expectRoadLog(page, 'The Ram Plate is on the car.');

  await toScreen(page, /^Map/);
  await page.locator('[data-hex="13,12"]').click();
  await button(page, 'Drive today only').click();
  await expect(page.getByRole('region', { name: 'Status' })).toContainText('(13,12)');
});

test('warns when no one could drive or tow it, and says why one can’t be bought', async ({
  page,
}) => {
  // One at the rig's wheel, one driving, and both of those vehicles towing already.
  await start(
    page,
    `const car = ${CAR}; w.fleet = [1, 2, 3].map((n) => ({ ...car, uid: 'vehicle-' + n })); w.fleet[0].driver = w.crew[1].id;`,
  );
  await vehicles(page);
  const sale = await pickRow(page, /^For sale: Motorcycle/);
  const buy = button(sale, 'Buy: New Motorcycle');
  await buy.click();
  const warning = page.getByRole('dialog', { name: 'Buy a new motorcycle' });
  await expect(warning).toContainText('The rig can’t move until enough vehicles have drivers');
  await button(warning, 'Don’t buy it').click();
  await expect(warning).toHaveCount(0);
  await expect(buy).toBeFocused();
  await expect(option(page, /^Motorcycle/)).toHaveCount(0);
  await buy.click();
  await button(warning, 'Buy it for $1,000').click();
  await expect(option(page, /^Motorcycle · 10\/10 HP · towed/)).toHaveAttribute(
    'aria-selected',
    'true',
  );

  const pays = page.getByRole('combobox', { name: 'Pay the garage in' });
  await pays.selectOption('credits');
  const refused = await pickRow(page, /^For sale: Truck · \$7,500 · credits are no good out here/);
  await expect(refused).toContainText('Can’t buy it now: Credits are no good out here.');
  await expect(button(refused, 'Buy: New Truck')).toBeDisabled();
  await editWorld(
    page,
    'w.fleet = []; w.away = { rigAt: { col: 13, row: 12 }, stayed: [w.crew[1].id], bullets: 0, fuel: 0, nights: 0, lostRest: false, rigEncounter: null, finds: { scrap: 900 } };',
  );
  await vehicles(page);
  await expect(await pickRow(page, /^For sale: Car/)).toContainText(
    'Can’t buy it now: The rig is parked at 13,12: go back to it first.',
  );
});

for (const [width, height] of [
  [320, 568],
  [390, 844],
  [844, 390],
] as const)
  test(`opens the new car with its driver to pick at ${width}x${height}`, async ({ page }) => {
    await start(page, `w.fleet = [${CAR}, { ...${CAR}, uid: 'vehicle-2' }]; w.crew.length = 1;`);
    await page.setViewportSize({ width, height });
    await vehicles(page);
    const sale = await pickRow(page, /^For sale: Car/);
    await expectNoScroll(page, 'a car for sale');
    await button(sale, 'Buy: New Car').click();
    const warning = page.getByRole('dialog', { name: 'Buy a new car' });
    await expectNoScroll(page, 'the warning before it’s bought');
    await button(warning, 'Buy it for $5,000').click();
    const bought = page.locator('.list-detail-pane:visible');
    await expect(bought.getByRole('heading', { name: 'Car 3' })).toBeVisible();
    await expect(bought.getByRole('combobox', { name: 'Driver: Car 3' })).toBeInViewport();
    await expectNoScroll(page, 'the bought car');
    // The focus stays with it, for the keyboard and a screen reader.
    expect(
      await page.evaluate(() => document.activeElement?.closest('.list-detail') !== null),
    ).toBe(true);
  });

test('keeps the focus on a car bought with the last of the money on a phone', async ({ page }) => {
  await start(page, 'w.stash.scrap = 600;');
  await page.setViewportSize({ width: 320, height: 568 });
  await vehicles(page);
  const sale = await pickRow(page, /^For sale: Car/);
  await button(sale, 'Buy: New Car').click();
  const bought = page.locator('.list-detail-pane:visible');
  await expect(bought.getByRole('heading', { name: 'Car' })).toBeVisible();
  await expect(bought.locator('.pages-box')).toBeFocused();
});
