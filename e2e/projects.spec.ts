import { readJournal } from './journal.ts';
import { expect, test, type Page } from '@playwright/test';
import { pickRow } from './rows.ts';
import { closeWindow, inWindow, openWindow } from './windows.ts';

// Phase 22a: major projects (docs/rules-adaptation.md, Major projects). Renown and crowns go into a
// project from a settlement on its map, and a project with no building work is done the moment
// its Renown covers it.
const starters = ['snag', 'grukk'].map((n) => `tools/sim/parties/starter/${n}.json`);
const WORLD_KEY = 'wastes-crawler.world';

async function begin(page: Page) {
  await page.goto('/#/arena');
  await page.getByLabel('Import character files').setInputFiles(starters);
  await expect(page.getByRole('region', { name: 'Roster' }).getByRole('listitem')).toHaveCount(2);
  await page.goto('/#/world');
  await expect(page.getByRole('heading', { name: 'Overland', level: 1 })).toBeVisible();
  await page.getByRole('combobox', { name: 'Front row, slot 1' }).selectOption({ label: 'Snag' });
  await page.getByRole('combobox', { name: 'Front row, slot 2' }).selectOption({ label: 'Grukk' });
  await page.getByRole('textbox', { name: 'Seed (optional)' }).fill('projects-e2e');
  await page.getByRole('button', { name: 'Start a new world' }).click();
  await page.getByRole('button', { name: 'Begin the journey' }).click();
}

/** Sets fields of the autosaved world, then picks the journey back up. */
async function patch(page: Page, fields: Record<string, unknown>) {
  await page.evaluate(
    ([key, set]) => {
      const save = JSON.parse(localStorage.getItem(key as string) as string);
      localStorage.setItem(key as string, JSON.stringify({ ...save, ...(set as object) }));
    },
    [WORLD_KEY, fields] as const,
  );
  await page.reload();
  await page.getByRole('button', { name: 'Continue journey' }).click();
}

test('puts Renown and crowns into a project, and finishes it once covered', async ({ page }) => {
  await begin(page);
  await patch(page, { renown: 5, purse: 100 });
  const panel = await openWindow(page, 'Projects');
  await expect(panel).toContainText('Renown: 5');
  await pickRow(page, /^Secure the West Road/, panel);
  await expect(panel).toContainText('Against it: the coast raiders (minor figures).');
  const work = panel.getByRole('group', { name: 'Work on Secure the West Road' });
  await work.getByRole('button', { name: 'Put in Renown (5)' }).click();
  await expect(panel).toContainText('Renown: 0');
  await expect(panel).toContainText('5 of 8 Renown so far.');
  for (let i = 0; i < 3; i++) await work.getByRole('button', { name: /^Buy 1 Renown/ }).click();
  // The road needs no building work, so covering it finishes it.
  await expect(panel.getByRole('option', { name: /^Secure the West Road · done/ })).toBeVisible();
  await closeWindow(page);
  expect(await readJournal(page)).toContain('Secure the West Road is done.');
});

test('pays for a project’s materials on site and spends a day building', async ({ page }) => {
  await begin(page);
  // Scrapmarch, where the pumps are worked from.
  await patch(page, { purse: 400, position: { col: 20, row: 8 }, visited: ['3,8', '20,8'] });
  const panel = await openWindow(page, 'Projects');
  await pickRow(page, /^Restart the Scrapmarch Pumps/, panel);
  await expect(panel).toContainText('When done: Hexes within 3 of Scrapmarch fill the water die');
  const build = panel.getByRole('group', { name: 'Build Restart the Scrapmarch Pumps' });
  await expect(build).toContainText('250 crowns of materials, then 25 days');
  await build.getByRole('button', { name: 'Pay for the materials' }).click();
  await expect(build).toContainText('25 days');
  await build.getByRole('button', { name: 'Spend a day building' }).click();
  await closeWindow(page);
  expect(await readJournal(page)).toContain('The party works on Restart the Scrapmarch Pumps');
  expect(await readJournal(page)).toContain('stays the night at the inn in Scrapmarch');
});

test('founds a workshop in a village and hires its smith in a town', async ({ page }) => {
  await begin(page);
  // Grimcairn, a village with no workshop.
  await patch(page, { purse: 400, position: { col: 17, row: 4 }, visited: ['3,8', '17,4'] });
  const panel = await openWindow(page, 'Projects');
  const row = await pickRow(page, /^Found a workshop/, panel);
  await row.getByRole('button', { name: 'Found a workshop' }).click();
  // The one just founded is picked.
  await expect(
    panel.getByRole('group', { name: 'A workshop in Grimcairn', exact: true }),
  ).toBeVisible();
  await expect(panel).toContainText('Needs a journeyman smith.');
  await expect(panel).toContainText('Hire a journeyman smith in a town that has a workshop.');
  // Back in Rubblegate, which has one.
  await patch(page, { position: { col: 3, row: 8 } });
  await openWindow(page, 'Projects');
  await pickRow(page, /^A workshop in Grimcairn/, panel);
  await panel.getByRole('button', { name: 'Hire a journeyman smith (100 crowns)' }).click();
  await closeWindow(page);
  await inWindow(page, 'NPCs', (npcs) =>
    expect(npcs).toContainText('journeyman, bound for Grimcairn to run a workshop'),
  );
});

test('begins a Working led by a 6th-level mage', async ({ page }) => {
  const three = ['snag', 'grukk', 'fizzwick'].map((n) => `tools/sim/parties/starter/${n}.json`);
  await page.goto('/#/arena');
  await page.getByLabel('Import character files').setInputFiles(three);
  await expect(page.getByRole('region', { name: 'Roster' }).getByRole('listitem')).toHaveCount(3);
  await page.goto('/#/world');
  await expect(page.getByRole('heading', { name: 'Overland', level: 1 })).toBeVisible();
  await page.getByRole('combobox', { name: 'Front row, slot 1' }).selectOption({ label: 'Snag' });
  await page.getByRole('combobox', { name: 'Front row, slot 2' }).selectOption({ label: 'Grukk' });
  await page
    .getByRole('combobox', { name: 'Rear row, slot 1' })
    .selectOption({ label: 'Fizzwick' });
  await page.getByRole('button', { name: 'Start a new world' }).click();
  await page.getByRole('button', { name: 'Begin the journey' }).click();
  // Fizzwick is a 6th-level High Mage with Magic-1, and the purse is full.
  await page.evaluate((key) => {
    const save = JSON.parse(localStorage.getItem(key) as string);
    for (const m of save.members)
      if (m.character.name === 'Fizzwick') {
        m.character.classes.levels = { 'full-high-mage': 6 };
        m.character.skills.magic = 1;
      }
    save.purse = 1000;
    localStorage.setItem(key, JSON.stringify(save));
  }, WORLD_KEY);
  await page.reload();
  await page.getByRole('button', { name: 'Continue journey' }).click();
  const panel = await openWindow(page, 'Workings');
  await pickRow(page, /^Watch-lamps/, panel);
  await expect(panel).toContainText('Fizzwick leads: 12 points');
  await panel.getByRole('button', { name: 'Begin (240 crowns, 51 days)' }).click();
  await expect(panel).toContainText('Watch-lamps, Rubblegate: Fizzwick, 51 days left');
});
