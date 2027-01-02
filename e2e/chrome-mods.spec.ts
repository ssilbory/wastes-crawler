import { expect, test, type Page } from '@playwright/test';
import { openTab } from './campaign-saves.ts';
import { pickRow } from './rows.ts';
import type { WastesWorld } from '../src/data/schemas/cwn/index.ts';
import { expectRoadLog, ROSTER } from './chrome-wastes-world.ts';

// Chrome Wastes gear mods (docs/rules-adaptation.md, Chrome Wastes: Gear mods, Mod upkeep): weapons
// and armor at camp, drones at a garage, cyber at a clinic.
const WORLD = 'wastes-crawler.chrome.world';

/** Rook rolls out of Gate Nine with Fix, Drive, and Heal, a drone, and an implant. */
async function rollOut(page: Page, level = 1) {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await expect(page.getByRole('button', { name: 'Make camp', exact: true })).toBeVisible();
  const w = await readWorld(page);
  const [rook] = w.crew;
  if (!rook) throw new Error('no crew');
  const skills = { ...rook.skills, fix: level, drive: level, heal: level };
  const drone = { model: 'roach', fittings: [], weapons: [], hp: 8, focusGear: false };
  const cyber = [{ id: 'gunlink', complication: null }];
  await editWorld(page, {
    crew: [{ ...rook, skills, drones: [drone], cyber }],
    stash: { ...w.stash, scrap: 5000, components: 2 },
  });
}

const readWorld = (page: Page): Promise<WastesWorld> =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) as string), WORLD);

/** Sets fields of the saved game, or drops those given as undefined, then reloads it. */
async function editWorld(
  page: Page,
  patch: { [K in keyof WastesWorld]?: WastesWorld[K] | undefined },
) {
  await page.evaluate(
    ({ key, fields }) => {
      const w = JSON.parse(localStorage.getItem(key) as string);
      localStorage.setItem(key, JSON.stringify({ ...w, ...fields }));
    },
    { key: WORLD, fields: patch },
  );
  await page.reload();
}

/** Nothing in the region pokes out of its side, on a phone above all. */
async function expectNoSideScroll(page: Page, name: string) {
  const over = await page
    .getByRole('region', { name, exact: true })
    .evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
}

test('builds a weapon mod at camp, night by night', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await rollOut(page);
  const camp = page.getByRole('dialog', { name: 'Camp' });
  const open = () => page.getByRole('button', { name: 'Make camp', exact: true }).click();
  await open();
  await openTab(page, 'Weapon and armor mods', camp);
  await camp.getByRole('combobox', { name: 'Work on' }).selectOption({ label: 'Rook: Rifle' });
  await camp.getByRole('combobox', { name: 'Mod to build' }).selectOption('customized');
  await expect(camp).toContainText('Fix-1 · $1,000 · 0 components · 28 nights, half with a helper');
  await camp.getByRole('button', { name: 'Start Customized' }).click();
  await expect(camp).toContainText("Customized for Rook's Rifle · 28 nights left");
  // The start was paid for at once, and the job is there to pick.
  expect((await readWorld(page)).stash.scrap).toBe(4900);
  // The mod work planned so far is kept while the other tab shows.
  await openTab(page, 'Jobs', camp);
  const job = camp.getByRole('combobox', { name: 'Rook', exact: true });
  await job.selectOption({ label: "Work on Customized for Rook's Rifle · 28 nights left" });
  await camp.getByRole('button', { name: 'Camp for the night' }).click();
  await expectRoadLog(page, "Rook works on Customized for Rook's Rifle: 27 nights to go.");
  const w = await readWorld(page);
  await editWorld(page, { modProjects: w.modProjects.map((p) => ({ ...p, left: 1 })) });
  await open();
  await expect(job).toHaveValue('mod:rifle-1');
  await camp.getByRole('button', { name: 'Camp for the night' }).click();
  await expectRoadLog(page, "Rook finishes Customized for Rook's Rifle.");
  await page.getByRole('button', { name: 'Crew and rig' }).click();
  await openTab(page, 'Upkeep');
  const upkeep = page.getByRole('region', { name: 'Mod upkeep' });
  await expect(upkeep).toContainText('Mods kept up: Rook: 1 of 3');
  await expect(upkeep).toContainText("Customized on Rook's Rifle · kept up by Rook");
});

test('calls off a mod at camp, and the rifle is as it was', async ({ page }) => {
  await rollOut(page);
  await page.getByRole('button', { name: 'Make camp', exact: true }).click();
  const camp = page.getByRole('dialog', { name: 'Camp' });
  await openTab(page, 'Weapon and armor mods', camp);
  await camp.getByRole('combobox', { name: 'Work on' }).selectOption({ label: 'Rook: Rifle' });
  await camp.getByRole('combobox', { name: 'Mod to build' }).selectOption('customized');
  await camp.getByRole('button', { name: 'Start Customized' }).click();
  await camp.getByRole('button', { name: 'Call off Customized' }).click();
  await expect(camp.getByRole('button', { name: /^Call off/ })).toHaveCount(0);
  const w = await readWorld(page);
  expect(w.modProjects).toEqual([]);
  expect(w.crew[0]?.inventory).toContainEqual({ kind: 'weapon', id: 'rifle', quantity: 1 });
});

test('builds and strips a drone mod at the garage', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await rollOut(page, 2);
  await page.getByRole('button', { name: 'Crew and rig' }).click();
  await openTab(page, 'Garage');
  await expect(page.getByRole('region', { name: 'Vehicle mods' })).toContainText(
    'a Tinker keeps up twice as many',
  );
  await openTab(page, 'Drones');
  const drones = page.getByRole('region', { name: 'Drone mods' });
  await drones.getByRole('combobox', { name: 'Mod to build' }).selectOption('boosted-engine');
  await expect(drones).toContainText('Fix-1 and Drive-2 · $5,750 · 0 components · 11 days');
  await expectNoSideScroll(page, 'Drone mods');
  await drones.getByRole('button', { name: 'Build Boosted Engine' }).click();
  await expect(page.getByRole('region', { name: 'Status' })).toContainText('Day 12');
  await expect(drones.getByRole('combobox', { name: 'Work on' })).toContainText(
    'Rook: Roach (Boosted Engine)',
  );
  await drones.getByRole('button', { name: 'Strip Boosted Engine (a day)' }).click();
  await expect(drones.getByRole('combobox', { name: 'Work on' })).not.toContainText('Boosted');
});

test('says why a drone’s mod can’t be stripped away from a garage', async ({ page }) => {
  await rollOut(page, 2);
  const { crew } = await readWorld(page);
  const mods = [{ id: 'heavy-plating' }];
  await editWorld(page, {
    crew: crew.map((o) => ({ ...o, drones: o.drones.map((d) => ({ ...d, mods })) })),
    position: { col: 6, row: 12 },
  });
  await page.getByRole('button', { name: 'Crew and rig' }).click();
  await openTab(page, 'Drones');
  const drones = page.getByRole('region', { name: 'Drone mods' });
  await expect(drones.getByRole('button', { name: /^Strip Heavy Plating/ })).toBeDisabled();
  await expect(drones.locator('.actions')).toContainText('there’s no garage here');
});

test('adds an Ace Driver’s free mod to the rig', async ({ page }) => {
  await rollOut(page);
  const { crew } = await readWorld(page);
  await editWorld(page, {
    crew: crew.map((o) => ({ ...o, foci: [...o.foci, { id: 'ace-driver', level: 2 }] })),
  });
  await page.getByRole('button', { name: 'Crew and rig' }).click();
  await openTab(page, 'Garage');
  const free = await pickRow(page, /^Build: an Ace Driver/);
  await free.getByRole('combobox', { name: 'Free mod' }).selectOption('chassis-1');
  await free.getByRole('button', { name: 'Add Chassis I' }).click();
  await expect(page.getByRole('region', { name: 'Vehicle mods' })).toContainText(
    'Chassis I · Rook’s free mod, no upkeep',
  );
  await openTab(page, 'Rig');
  await expect(page.getByRole('region', { name: 'The rig' })).toContainText(
    'Chassis I (an Ace Driver’s free mod, no upkeep)',
  );
});

test('builds a cyber mod at the clinic', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await rollOut(page, 2);
  await editWorld(page, { position: { col: 14, row: 12 } });
  await page.getByRole('button', { name: 'Rustwater', exact: true }).click();
  await openTab(page, 'Doc');
  const mods = await pickRow(page, /^Mod Rook/);
  await mods.getByRole('combobox', { name: 'Mod to build' }).selectOption('targeting-processor');
  await expect(mods).toContainText('Fix-2 and Heal-1 · $13,000 · 0 components · 11 days');
  await expectNoSideScroll(page, 'Street doc');
  await mods.getByRole('button', { name: 'Build Targeting Processor' }).click();
  await expect(page.getByRole('region', { name: 'Street doc' })).toContainText(
    'Gunlink (Targeting Processor)',
  );
});

test('loads a game saved before mod work', async ({ page }) => {
  await rollOut(page);
  const gone = { modProjects: undefined, modWork: undefined, cyberdocMods: undefined };
  await editWorld(page, { ...gone, campPlan: undefined });
  expect(await readWorld(page)).not.toHaveProperty('modProjects');
  await page.getByRole('button', { name: 'Make camp', exact: true }).click();
  const camp = page.getByRole('dialog', { name: 'Camp' });
  await expect(camp.getByText('Weapon and armor mods').last()).toBeAttached();
  await camp.getByRole('button', { name: 'Camp for the night' }).click();
  await expect(page.getByRole('heading', { name: 'The City Edge: day 2' })).toBeVisible();
  expect((await readWorld(page)).modProjects).toEqual([]);
});

test('frees a rifle from saved work on a mod the game no longer has', async ({ page }) => {
  await rollOut(page);
  const { crew } = await readWorld(page);
  await editWorld(page, {
    crew: crew.map((o) => ({
      ...o,
      inventory: o.inventory.map((i) => (i.id === 'rifle' ? { ...i, serial: 'rifle-1' } : i)),
    })),
    modProjects: [{ serial: 'rifle-1', mod: 'gone', left: 4, paid: 1 }],
  });
  await expectRoadLog(page, 'is called off, saving 1 special component.');
  await page.getByRole('button', { name: 'Make camp', exact: true }).click();
  const camp = page.getByRole('dialog', { name: 'Camp' });
  await openTab(page, 'Weapon and armor mods', camp);
  await camp.getByRole('combobox', { name: 'Work on' }).selectOption({ label: 'Rook: Rifle' });
  await camp.getByRole('combobox', { name: 'Mod to build' }).selectOption('customized');
  await expect(camp.getByRole('button', { name: 'Start Customized' })).toBeEnabled();
});
