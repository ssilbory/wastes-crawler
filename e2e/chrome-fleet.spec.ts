import { expect, test, type Page } from '@playwright/test';
import { editWorld, garageView, openTab, toScreen } from './campaign-saves.ts';
import { pickRow } from './rows.ts';
import { JIN, PLAIN, seedRoster } from './chrome-fighters.ts';
import { expectRoadLog } from './chrome-wastes-world.ts';

// Kept vehicles (docs/rules-adaptation.md, Chrome Wastes: Kept vehicles): a stolen car kept with
// the rig, given a driver, driven, fought from beside the rig, and repaired at a garage.
const button = (within: Page | ReturnType<Page['locator']>, name: string | RegExp) =>
  within.getByRole('button', { name, exact: typeof name === 'string' });
const KEPT = `w.fleet = [{ uid: 'vehicle-1', model: 'car', hp: 9, fuel: 5, fault: true, driver: null, riders: [], fittings: [], weapons: [], mods: [], backlog: {} }]; w.stash.scrap = 2000;`;
/** A gang member on a motorcycle, caught up with the convoy. */
const BIKERS = `w.encounter = { entry: 5, count: 1, hostile: true, scouted: false, caught: true };`;

async function vehicles(page: Page) {
  await toScreen(page, /^Crew and rig/);
  await openTab(page, 'Garage');
  await garageView(page, 'Vehicles');
  return pickRow(page, /^Car · \d+\/30 HP · /);
}

test('keeps a car, gives it a driver, drives and fights with it, and repairs it', async ({
  page,
}) => {
  await seedRoster(page, [JIN, { ...PLAIN, id: 'rook', name: 'Rook' }]);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Jin Park' }).check();
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await button(page, 'Roll out').click();
  await editWorld(page, KEPT);

  let car = await vehicles(page);
  await expect(car).toContainText('No one drives it: it’s towed behind the convoy.');
  await car.getByRole('combobox', { name: 'Driver: Car' }).selectOption({ label: 'Rook' });
  await expectRoadLog(page, 'Rook drives the car.');
  car = await vehicles(page);
  await expect(car).toContainText('Rook drives.');
  await expect(car).toContainText('Fuel 5.0/5, with a fault that burns double fuel.');

  await toScreen(page, /^Map/);
  const status = page.getByRole('region', { name: 'Status' });
  await expect(status.getByTitle(/kept vehicles’ tanks hold 5\.0 more$/)).toBeVisible();
  await page.locator('[data-hex="3,12"]').click();
  await button(page, 'Drive today only').click();
  await expect(status.getByTitle(/kept vehicles’ tanks hold [0-4]\.\d more$/)).toBeVisible();

  await editWorld(page, BIKERS);
  const encounter = page.getByRole('group', { name: 'Encounter' });
  await expect(page.getByText('The rig and the car fight side by side.')).toBeVisible();
  await encounter.getByRole('button', { name: 'Fight' }).click();
  const road = page.getByRole('group', { name: 'The road' });
  await expect(road).toContainText('The Rig');
  await expect(road).toContainText('Car');
  await expect(road.getByRole('button', { name: /in Car, driving/ })).toBeVisible();
  await page.getByRole('button', { name: 'Auto-resolve' }).click();
  await expect(page.getByRole('status')).toHaveText(/Victory\.|Defeat\./);
  await page.getByRole('button', { name: 'Back to the road' }).click();

  await editWorld(page, 'w.position = { col: 14, row: 12 }; w.encounter = null;');
  car = await vehicles(page);
  const repair = car.getByRole('button', { name: /^Repair · \$[\d,]+$/ });
  await expect(repair).toBeEnabled();
  await repair.click();
  await expectRoadLog(page, /The garage repairs the car for \$[\d,]+ in scrap\./);
  car = await vehicles(page);
  await expect(car).toContainText('30/30 HP.');
});
