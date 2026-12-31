import { expect, type Locator, type Page } from '@playwright/test';
import {
  editWorld,
  garageView,
  openHeavyCampaign,
  openTab,
  pickRow,
  toScreen,
} from './campaign-saves.ts';
import { expectNoScroll } from './no-scroll.ts';
import { openWindow } from './windows.ts';

const CREW_TABS = ['Crew', 'Magic', 'Hacking', 'Rig', 'Garage', 'Drones', 'Upkeep'];
/** Rows whose detail is a form or a long text; every tab's first row is checked besides. */
const ROWS: Record<string, string | RegExp> = {
  Crew: /^Captured water hauler/,
  Guards: /^Elite bodyguard/,
  Magic: /^Mara Vale/,
  Garage: /^Build: an Ace Driver/,
  Doc: /^Mod Jin Park/,
};

/** Three kept vehicles: a car with a mod, a driver, and riders, a broken-down motorcycle, and a wreck. */
const FLEET = `
  const kept = (uid, model, hp, driver, riders, mods = [], backlog = {}) => ({ uid, model, hp, fuel: 2, fault: true, driver, riders, fittings: ['ram-plate', 'armor-plating'], weapons: [], mods, backlog });
  w.fleet = [kept('vehicle-1', 'car', 9, w.crew[1].id, [w.crew[2].id, w.crew[3].id], ['engine-1']), kept('vehicle-2', 'motorcycle', 10, w.crew[6].id, [], ['engine-1'], { 'engine-1': 9 }), kept('vehicle-3', 'car', 0, null, [])];
  w.stash.parts = ['rocket-launcher', 'rocket-launcher', 'rifle'].map((id) => ({ kind: 'weapon', id }));
`;

/** A list, its first row, and the row that has the most to show. */
async function walkList(page: Page, within: Page | Locator, where: string, row?: string | RegExp) {
  await expectNoScroll(page, where);
  const back = within.getByRole('button', { name: 'Back to the list' });
  const alone = (await within.locator('.list-detail.one:visible').count()) > 0;
  if (alone) {
    await within.locator('.list-detail:visible').getByRole('option').first().click();
    await expectNoScroll(page, `${where}, its first row`);
    await back.click();
  }
  if (!row) return;
  await pickRow(page, row, within);
  await expectNoScroll(page, `${where}, ${String(row)}`);
  if (alone) await back.click();
}

async function walkTabs(page: Page, tabs: readonly string[]) {
  for (const tab of tabs) {
    await openTab(page, tab);
    if (tab === 'Doc')
      await page.getByRole('combobox', { name: 'Patient' }).selectOption({ label: 'Jin Park' });
    await walkList(page, page, `${tab} tab`, ROWS[tab]);
  }
}

/** The popup that says what a change to a vehicle, or a new one, means, opened and closed. */
async function walkWarning(page: Page, row: RegExp, button: string, title = button, keep = 'Keep') {
  const detail = await pickRow(page, row);
  await detail.getByRole('button', { name: button, exact: true }).click();
  const popup = page.getByRole('dialog', { name: new RegExp(`^${title}`) });
  await expect(popup).toBeVisible();
  await expectNoScroll(page, `the warning for ${String(row)}`);
  await popup.getByRole('button', { name: keep }).click();
  await expect(popup).toHaveCount(0);
}

/** The garage's vehicle picker, a kept car's mods, and the kept vehicles' list. */
async function walkFleetGarage(page: Page) {
  await editWorld(page, FLEET);
  await toScreen(page, /^Crew and rig/);
  await openTab(page, 'Garage');
  const pick = page.getByRole('combobox', { name: 'Vehicle to work on' });
  await pick.selectOption({ label: 'Car 1 · driven' });
  await walkList(page, page, 'Garage tab, a kept car', /^Build: Chassis I/);
  await pick.selectOption({ label: 'Motorcycle · broken down, towed' });
  await walkList(page, page, 'Garage tab, a motorcycle', /^On the motorcycle: Engine I/);
  await garageView(page, 'Fittings');
  await walkList(page, page, 'a motorcycle’s fittings', /^Buy: Hardpoint Support/);
  await pick.selectOption({ label: 'Car 1 · driven' });
  await walkList(page, page, 'a car’s fittings', /^On Car 1: Ram Plate/);
  await pick.selectOption({ label: 'The rig' });
  await walkList(page, page, 'the rig’s fittings', /^In parts: Rocket Launcher ×2/);
  await walkWarning(page, /^On the rig: Tool Rack/, 'Take it off');
  await garageView(page, 'Vehicles');
  await walkList(page, page, 'Vehicles on the Garage tab', /^Car 1 · 9\/30 HP · driven/);
  await walkList(page, page, 'a broken-down vehicle', /^Motorcycle · 10\/10 HP · broken down/);
  await walkList(page, page, 'a car for sale', /^For sale: Car/);
  await page.getByRole('combobox', { name: 'Pay the garage in' }).selectOption('credits');
  await walkList(page, page, 'a truck refused', /^For sale: Truck · \$11,250 · credits/);
}

/** The garage's vehicles for sale with none kept, then bought by one operator who is towing one. */
export async function walkVehicleSale(page: Page): Promise<void> {
  await openHeavyCampaign(page, 16);
  const open = async (change: string) => {
    await editWorld(page, change);
    await toScreen(page, /^Crew and rig/);
    await openTab(page, 'Garage');
    await garageView(page, 'Vehicles');
  };
  await open('w.fleet = [];');
  await walkList(page, page, 'vehicles for sale with none kept', /^For sale: Truck/);
  await open(
    "w.crew.length = 1; w.enlisted.length = 1; w.fleet = [{ uid: 'vehicle-1', model: 'car', hp: 0, fuel: 2, fault: true }];",
  );
  const bike = /^For sale: Motorcycle/;
  await walkWarning(page, bike, 'Buy: New Motorcycle', 'Buy a new', 'Don’t buy it');
  const detail = await pickRow(page, bike);
  await detail.getByRole('button', { name: 'Buy: New Motorcycle' }).click();
  await page.getByRole('button', { name: 'Buy it for $1,500' }).click();
  await expect(page.getByRole('combobox', { name: 'Driver: Motorcycle' })).toBeInViewport();
  await expectNoScroll(page, 'the bought motorcycle');
}

/** The town and crew pages with sixteen crew and over 80 items, then the bar with six. */
export async function walkCampaign(page: Page): Promise<void> {
  await openHeavyCampaign(page, 16);
  await toScreen(page, /^Last Stop/);
  await expectNoScroll(page, 'the town');
  await walkTabs(page, ['Jobs', 'Trade', 'Doc', 'Guards', 'Camp leads', 'Recruit']);
  await openTab(page, 'Trade');
  await page.getByRole('tab', { name: 'Sell', exact: true }).click();
  await expectNoScroll(page, 'Trade tab, selling');
  await toScreen(page, /^Crew and rig/);
  await walkTabs(page, CREW_TABS);
  await openTab(page, 'Crew');
  await walkList(page, page, 'a guard on the Crew tab', /^Wilhelmina Castellanos-Stroud, guard/);
  await page.getByRole('button', { name: /^Crew 19, \d+ hurt/ }).click();
  await expect(page.getByRole('dialog', { name: 'Crew' })).toBeVisible();
  await expectNoScroll(page, 'the crew popup');
  await page.keyboard.press('Escape');
  // The road log shows under the page, or on a phone behind a button.
  const { width, height } = page.viewportSize() as { width: number; height: number };
  if (width <= 760 || height <= 500) {
    await page.getByRole('button', { name: 'Road log', exact: true }).click();
    await expectNoScroll(page, 'the road log');
    await page.keyboard.press('Escape');
  }
  await editWorld(page, 'w.crew.length = 6; w.enlisted.length = 6;');
  await toScreen(page, /^Crew and rig/);
  await expectNoScroll(page, 'the crew page with six');
}

/** The garage with sixteen crew and three kept vehicles. */
export async function walkGarage(page: Page): Promise<void> {
  await openHeavyCampaign(page, 16);
  await walkFleetGarage(page);
}

/** The sheets of a hacker with a full pack and of a caster with twelve spirits. */
const SHEETS: [string, string[]][] = [
  ['Jin Park', ['Sheet', 'Gear', 'Cyber', 'Deck', 'Give']],
  ['Mara Vale', ['Magic']],
];

/** An operator's sheet tab by tab, and the ☰ menu's windows. */
export async function walkWindows(page: Page): Promise<void> {
  await openHeavyCampaign(page, 16);
  await toScreen(page, /^Crew and rig/);
  for (const [who, tabs] of SHEETS) {
    const row = await pickRow(page, new RegExp(`^${who}`));
    await row.getByRole('button', { name: `${who} · Sheet and inventory` }).click();
    const sheet = page.getByRole('dialog', { name: 'Characters' });
    for (const tab of tabs) {
      await openTab(page, tab, sheet);
      if (tab === 'Sheet') await expectNoScroll(page, `${who}, ${tab} tab`);
      else await walkList(page, sheet, `${who}, ${tab} tab`);
    }
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
  }
  for (const name of ['Leads', 'Contracts', 'Known foes']) {
    await walkList(page, await openWindow(page, name), `the ${name} window`);
    await page.keyboard.press('Escape');
  }
}
