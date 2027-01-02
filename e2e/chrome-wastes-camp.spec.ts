import { expect, test, type Page } from '@playwright/test';
import { createRng } from '../src/rules/rng.ts';
import { openTab } from './campaign-saves.ts';
import { pickRow } from './rows.ts';
import { expectRoadLog, makeCamp, ROSTER } from './chrome-wastes-world.ts';

// Chrome Wastes camp (docs/rules-adaptation.md, Chrome Wastes: Camp): a job for each operator,
// and foes who come at the camp in the night.
const WORLD = 'wastes-crawler.chrome.world';

/** Rook rolls out of Gate Nine and drives four hexes of highway, to 6,12. */
async function rollOut(page: Page) {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
  await page.goto('/#/chrome/wastes/seed/road-1');
  await page.getByRole('checkbox', { name: 'Rook' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await page.locator('[data-hex="6,12"]').click();
  await page.getByRole('button', { name: 'Drive today only' }).click();
}

/** Sets fields of the saved game, then reloads it. */
async function editWorld(page: Page, patch: Record<string, unknown>) {
  await page.evaluate(
    ({ key, fields }) => {
      const w = JSON.parse(localStorage.getItem(key) as string);
      localStorage.setItem(key, JSON.stringify({ ...w, ...fields }));
    },
    { key: WORLD, fields: patch },
  );
  await page.reload();
}

test('plans a night at camp, and keeps the plan for the next', async ({ page }) => {
  await rollOut(page);
  await page.getByRole('button', { name: 'Make camp', exact: true }).click();
  const camp = page.getByRole('dialog', { name: 'Camp' });
  await expect(camp).toContainText('Jobs are checked against 8 out here.');
  await expect(camp).toContainText("Rook is Alert: the crew won't be caught unaware.");
  const job = camp.getByRole('combobox');
  // Nothing needs mending, so Rook's Notice puts him on watch.
  await expect(job).toHaveValue('watch');
  await expect(job.locator('option')).toHaveText([
    'Sleep',
    'Keep watch · Wis/Notice +1',
    'Work on the rig · Int/Fix -1, 28%',
    'Scavenge nearby · Wis/Survive -1, 28%',
    'Patch up the crew · Int or Dex/Heal -1, 28% (no medkit)',
  ]);
  await job.selectOption('scavenge');
  await camp.getByRole('button', { name: 'Camp for the night' }).click();
  await expect(camp).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'The City Edge: day 2' })).toBeVisible();
  await expectRoadLog(page, /Rook scavenges \(\d+ vs 8\)/);
  await page.getByRole('button', { name: 'Make camp', exact: true }).click();
  await expect(camp.getByRole('combobox')).toHaveValue('scavenge');
});

test('foes who come at the camp in the night meet the watch', async ({ page }) => {
  await rollOut(page);
  // Seed 62's first 1d18 is a 1: the highway's encounter check meets someone tonight.
  await editWorld(page, { rng: createRng(62).state() });
  await makeCamp(page);
  const encounter = page.getByRole('group', { name: 'Encounter' });
  await expect(encounter).toContainText('creep up on the camp, but the crew saw them coming.');
  await expect(encounter.getByRole('button', { name: /^(Drive off|Run)$/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'The City Edge: day 2' })).toBeVisible();
});

test('a crew caught unaware must fight, and the foes strike first', async ({ page }) => {
  await rollOut(page);
  const encounter0 = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
  await editWorld(page, { encounter: { ...encounter0, ambush: 'surprised' } });
  const encounter = page.getByRole('group', { name: 'Encounter' });
  await expect(encounter).toContainText('hit the camp before anyone wakes.');
  await expect(encounter).toContainText(/(Looks easy|Risky|Looks hard|Deadly): the crew wins/);
  await expect(
    encounter.getByRole('button', { name: /Drive off|Run|on foot|from the rig/ }),
  ).toHaveCount(0);
  await encounter.getByRole('button', { name: 'Fight', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Fight, round/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Fight log' })).toContainText(
    'The foes strike first, a free round before initiative.',
  );
});

test('a mod stripped off in the wild brings the night, and foes, to the map', async ({ page }) => {
  await rollOut(page);
  await editWorld(page, { rng: createRng(62).state() });
  await page.getByRole('button', { name: 'Crew and rig' }).click();
  await openTab(page, 'Garage');
  const tanks = await pickRow(page, /^On the rig: Supplementary Tanks/);
  await expect(tanks).toContainText('then a night at camp. Foes may come: Rook keeps watch.');
  await tanks.getByRole('button', { name: 'Strip it' }).click();
  await expect(page.getByRole('heading', { name: 'The City Edge: day 2' })).toBeVisible();
  const encounter = page.getByRole('group', { name: 'Encounter' });
  await expect(encounter).toContainText('creep up on the camp, but the crew saw them coming.');
  await encounter
    .getByRole('button', { name: /^Fight/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: /Fight, round/ })).toBeVisible();
});

/** Rook, on the road with a modded rifle, and the camp plan open at the mods. */
async function campWithMod(page: Page, seed: number) {
  await rollOut(page);
  const inventory = [
    { kind: 'armor', id: 'street-leathers', quantity: 1 },
    { kind: 'weapon', id: 'rifle', quantity: 1, serial: 'r', mods: [{ id: 'customized' }] },
  ];
  await page.evaluate(
    ({ key, items, rng }) => {
      const w = JSON.parse(localStorage.getItem(key) as string);
      w.crew[0].inventory = items;
      localStorage.setItem(key, JSON.stringify({ ...w, rng }));
    },
    { key: WORLD, items: inventory, rng: createRng(seed).state() },
  );
  await page.reload();
  await page.getByRole('button', { name: 'Make camp', exact: true }).click();
  const camp = page.getByRole('dialog', { name: 'Camp' });
  await openTab(page, 'Weapon and armor mods', camp);
  const gear = camp.getByRole('combobox', { name: 'Work on' });
  await gear.selectOption({ label: 'Rook: Rifle (Customized)' });
  return camp;
}

test('a weapon mod stripped off in the camp plan says a night passes', async ({ page }) => {
  const camp = await campWithMod(page, 62);
  await expect(camp).toContainText('Foes may come: Rook keeps watch.');
  await camp.getByRole('button', { name: 'Strip Customized (a day and a night)' }).click();
  await expect(camp).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Encounter' })).toContainText('creep up');
});

test('stripping in the camp plan keeps the watch picked there, and ends the plan after a quiet night', async ({
  page,
}) => {
  const camp = await campWithMod(page, 1);
  await openTab(page, 'Jobs', camp);
  await camp.getByRole('combobox', { name: 'Rook', exact: true }).selectOption('sleep');
  await openTab(page, 'Weapon and armor mods', camp);
  await expect(camp).toContainText('Foes may come: no one keeps watch.');
  await camp.getByRole('button', { name: 'Strip Customized (a day and a night)' }).click();
  await expect(camp).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Encounter' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'The City Edge: day 2' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Make camp', exact: true })).toBeFocused();
  // The pick was never confirmed, so it is not the plan for the next night.
  await page.getByRole('button', { name: 'Make camp', exact: true }).click();
  await expect(camp.getByRole('combobox', { name: 'Rook', exact: true })).toHaveValue('watch');
});
