import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { garageView, openHeavyCampaign, openTab, toScreen } from './campaign-saves.ts';
import { pickRow } from './rows.ts';
import { expectNoScroll, expectNoScrollPaged } from './no-scroll.ts';
import { makeCamp, ROSTER } from './chrome-wastes-world.ts';

const pixels = (view: Locator) => view.evaluate((el: HTMLCanvasElement) => el.toDataURL());

async function setup(page: Page) {
  const tech = ROSTER.replace('"drive":0}', '"drive":1,"fix":1}').replace(
    '"cash":210',
    '"cash":5000',
  );
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, tech);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
}

test('previews each campaign chassis and keeps the selected fittings on rollout', async ({
  page,
}) => {
  await setup(page);
  const designer = page.getByRole('group', { name: 'The rig' });
  const image = designer.getByRole('img', { name: /side view/ });
  const chassis = designer.getByRole('combobox', { name: 'Chassis' });
  for (const id of ['apc', 'gev', 'car']) {
    await chassis.selectOption(id);
    await expect(image).toHaveScreenshot(`preview-${id}.png`);
  }
  const plain = await pixels(image);
  await designer.getByText(/^Fittings: none/).click();
  await designer.getByRole('button', { name: 'Add Armor Plating' }).click();
  const plated = await pixels(image);
  expect(plated).not.toBe(plain);
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.getByRole('button', { name: 'Crew and rig' }).click();
  await openTab(page, 'Rig');
  expect(await pixels(page.getByRole('img', { name: 'Car side view' }))).toBe(plated);
});

test('shows installed mods through damage, camp repairs and stripping', async ({ page }) => {
  await setup(page);
  const stock = await pixels(page.getByRole('img', { name: 'Truck side view' }));
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Roll out').click();
  await button('Crew and rig').click();
  await openTab(page, 'Rig');
  const sheet = page.getByRole('region', { name: 'The rig' });
  const truck = sheet.getByRole('img', { name: 'Truck side view' });
  const mods = page.getByRole('region', { name: 'Vehicle mods' });
  const inGarage = mods.getByRole('img', { name: 'Truck side view' });
  await expect(sheet.locator('.rig-view')).toHaveScreenshot('truck-desktop.png');
  expect(await pixels(truck)).toBe(stock);
  await openTab(page, 'Garage');
  await expect(inGarage).toBeInViewport();
  expect(await pixels(inGarage)).toBe(stock);
  const stripSeats = async () => {
    const installed = await pickRow(page, /^On the rig: Extra Seating/);
    await installed.getByRole('button', { name: 'Strip it' }).click();
  };
  await stripSeats();
  const withoutSeats = await pixels(inGarage);
  expect(withoutSeats).not.toBe(stock);
  await mods.getByLabel('Pay the garage in').selectOption('credits');
  const seating = await pickRow(page, /^Build: Extra Seating/);
  await seating.getByRole('button', { name: 'Build' }).click();
  expect(await pixels(inGarage)).toBe(stock);
  async function damage(hp: number) {
    await page.evaluate((hp) => {
      const key = 'wastes-crawler.chrome.world';
      const world = JSON.parse(localStorage.getItem(key) as string);
      world.rig.hp = hp;
      world.stash.scrap = 100;
      localStorage.setItem(key, JSON.stringify(world));
    }, hp);
    await page.reload();
    await button('Crew and rig').click();
    await openTab(page, 'Rig');
    await expect(sheet).toContainText(`${hp}/35`);
    expect(await pixels(truck)).not.toBe(stock);
  }
  await damage(4);
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(sheet.locator('.rig-view')).toHaveScreenshot('damaged-phone.png');
  await expectNoScrollPaged(page, 'damaged rig');
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(truck).toBeInViewport({ ratio: 1 });
  await expectNoScroll(page, 'damaged rig in landscape');
  await page.setViewportSize({ width: 1280, height: 720 });
  await damage(32);
  await button('Map').click();
  await makeCamp(page);
  await button('Crew and rig').click();
  await openTab(page, 'Rig');
  await expect(sheet).toContainText('35/35');
  expect(await pixels(truck)).toBe(stock);
  await openTab(page, 'Garage');
  await stripSeats();
  expect(await pixels(inGarage)).toBe(withoutSeats);

  // An Ace Driver's free mod is saved separately from the garage-built copies.
  await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const world = JSON.parse(localStorage.getItem(key) as string);
    world.crew[0].foci.push({ id: 'ace-driver', level: 2 });
    world.rig.ace = { driver: world.crew[0].id, mod: 'extra-seating' };
    localStorage.setItem(key, JSON.stringify(world));
  });
  await page.reload();
  await button('Crew and rig').click();
  await openTab(page, 'Rig');
  await expect(sheet).toContainText('Extra Seating (an Ace Driver’s free mod');
  expect(await pixels(truck)).toBe(stock);
});

test('builds and strips a mod on a kept car, apart from the rig', async ({ page }) => {
  await setup(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Roll out').click();
  await page.evaluate(() => {
    const key = 'wastes-crawler.chrome.world';
    const world = JSON.parse(localStorage.getItem(key) as string);
    const bare = { driver: null, riders: [], fittings: [], weapons: [], mods: [], backlog: {} };
    world.fleet = [{ uid: 'vehicle-1', model: 'car', hp: 30, fuel: 5, fault: false, ...bare }];
    localStorage.setItem(key, JSON.stringify(world));
  });
  await page.reload();
  await button('Crew and rig').click();
  await openTab(page, 'Garage');
  const mods = page.getByRole('region', { name: 'Vehicle mods' });
  const pick = mods.getByRole('combobox', { name: 'Vehicle to work on' });
  await expect(pick.locator('option')).toHaveText(['The rig', 'Car · towed']);
  await pick.selectOption({ label: 'Car · towed' });
  await expect(mods.getByRole('img', { name: 'Car side view' })).toBeAttached();
  await mods.getByLabel('Pay the garage in').selectOption('credits');
  const seating = await pickRow(page, /^Build: Extra Seating/);
  await seating.getByRole('button', { name: 'Build' }).click();
  await pickRow(page, /^On the car: Extra Seating/);
  await pick.selectOption({ label: 'The rig' });
  await expect(mods.getByRole('option', { name: /^On the car/ })).toHaveCount(0);
  await expect(
    mods.getByRole('option', { name: /^On the rig: Extra Seating · factory/ }),
  ).toHaveCount(1);
  await pick.selectOption({ label: 'Car · towed' });
  const fitted = await pickRow(page, /^On the car: Extra Seating/);
  await fitted.getByRole('button', { name: 'Strip it' }).click();
  await expect(mods.getByRole('option', { name: /^On the car/ })).toHaveCount(0);

  // A kept vehicle's row opens the garage on it.
  await pick.selectOption({ label: 'The rig' });
  await garageView(page, 'Vehicles');
  const car = await pickRow(page, /^Car/);
  await car.getByRole('button', { name: 'Mods: Car' }).click();
  await expect(pick).toHaveValue('vehicle-1');
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(pick).toBeInViewport();
  await expectNoScrollPaged(page, 'the garage picker on a phone');
  await page.setViewportSize({ width: 568, height: 320 });
  await expectNoScroll(page, 'the garage picker in landscape');
});

test.describe('on a short phone with large text', () => {
  test.use({ viewport: { width: 568, height: 320 }, isMobile: true, hasTouch: true });

  test('keeps the gauge beside the rig sheet and its page buttons clear', async ({ page }) => {
    const { settings } = JSON.parse(readFileSync('data/content/settings-defaults.json', 'utf8'));
    await page.addInitScript(
      (text) => localStorage.setItem('wastes-crawler.settings', text),
      JSON.stringify({ ...settings, textSize: 'large' }),
    );
    await openHeavyCampaign(page, 16);
    await toScreen(page, /^Crew and rig/);
    await openTab(page, 'Rig');
    const gauge = page.getByRole('region', { name: 'The rig' }).locator('figcaption');
    await expect(gauge).toBeInViewport({ ratio: 1 });
    await expect(gauge).toContainText('35/35');
    expect(await gauge.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await expectNoScrollPaged(page, 'rig with large text');
  });
});
