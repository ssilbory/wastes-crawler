import { readJournal } from './journal.ts';
import { expect, test, type Page } from '@playwright/test';
import { pickRow } from './rows.ts';
import { goTo } from './town-tabs.ts';

// Phase 10: crafting. Fizzwick (Craft-0 and the Artisan focus) builds gear at Rubblegate's workshop,
// and stays behind to finish a mastercrafted weapon. The rules are unit tested.
const starters = ['snag', 'fizzwick'].map((n) => `tools/sim/parties/starter/${n}.json`);
const WORLD_KEY = 'wastes-crawler.world';

async function start(page: Page) {
  await page.goto('/#/arena');
  await page.getByLabel('Import character files').setInputFiles(starters);
  await expect(page.getByRole('region', { name: 'Roster' }).getByRole('listitem')).toHaveCount(
    starters.length,
  );
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('link', { name: 'Overland' }).click();
  // The arena has a formation of its own: wait for the Overland page before picking slots.
  await expect(page.getByRole('heading', { name: 'Overland', level: 1 })).toBeVisible();
  await page.getByRole('combobox', { name: 'Front row, slot 1' }).selectOption({ label: 'Snag' });
  await page
    .getByRole('combobox', { name: 'Front row, slot 2' })
    .selectOption({ label: 'Fizzwick' });
  await page.getByRole('textbox', { name: 'Seed (optional)' }).fill('crafting-e2e');
  await page.getByRole('button', { name: 'Start a new world' }).click();
  await page.getByRole('button', { name: 'Begin the journey' }).click();
  // Both PCs must be in the party before the save is edited.
  await expect(page.getByRole('region', { name: 'Party' })).toContainText('Fizzwick');
  // Enough crowns for a mastercrafted spear and the rent.
  await page.evaluate((key) => {
    const save = JSON.parse(localStorage.getItem(key) as string);
    save.purse = 200;
    localStorage.setItem(key, JSON.stringify(save));
  }, WORLD_KEY);
  await page.reload();
  await page.getByRole('button', { name: 'Continue journey' }).click();
  await page.getByRole('button', { name: 'Visit Rubblegate' }).click();
  await goTo(page, 'Workshop', 'Make');
}

test('builds a crowbar in a day, then leaves the crafter to finish a mastercrafted spear', async ({
  page,
}, testInfo) => {
  await start(page);
  const make = page.getByRole('region', { name: 'Make' });
  await make.getByRole('combobox', { name: 'Make' }).selectOption({ label: 'Crowbar' });
  await make.getByRole('button', { name: /^Start \(4 crowns, 1 day\)$/ }).click();
  expect(await readJournal(page)).toContain('Fizzwick starts on a Crowbar: 1 day of work.');
  await goTo(page, 'Workshop', 'Under way');
  await page.getByRole('button', { name: 'Work a day and sleep at the inn' }).click();
  expect(await readJournal(page)).toContain('Fizzwick finishes the Crowbar.');
  await goTo(page, 'Workshop', 'Make');

  await make.getByRole('combobox', { name: 'Make' }).selectOption({ label: 'Spear, Light' });
  await make.getByRole('combobox', { name: 'Quality' }).selectOption('mastercrafted');
  await make.getByRole('button', { name: /^Start \(50 crowns, 14 days\)$/ }).click();
  await goTo(page, 'Workshop', 'Under way');
  const underway = page.getByRole('region', { name: 'Under way' });
  await expect(underway).toContainText('Fizzwick: mastercrafted Spear, Light, 14 days left');
  await page.screenshot({ path: testInfo.outputPath('workshop.png'), fullPage: true });
  await underway.getByRole('button', { name: 'Stay to finish it' }).click();
  await expect(underway).toContainText('at the workshop in Rubblegate');
  expect(await readJournal(page)).toContain('Fizzwick stays at the workshop in Rubblegate');

  await goTo(page, 'Shop', 'Pack');
  await expect(page.getByRole('region', { name: "Snag's pack" })).toBeVisible();
  await goTo(page, 'Tavern', 'Party');
  const tavern = await pickRow(page, /^Fizzwick · /);
  await tavern.getByRole('button', { name: 'Rejoin' }).click();
  await expect(page.locator('.town-message')).toContainText('still at work in the workshop');
});

// Phase 10b: a mod paid in loot dice and built at the workshop, then kept up each night.
test('builds Customized onto a spear and keeps it maintained', async ({ page }, testInfo) => {
  await start(page);
  await page.evaluate((key) => {
    const save = JSON.parse(localStorage.getItem(key) as string);
    save.loot = [{ count: 8, sides: 6 }];
    save.components = { 'cold-iron': 1 };
    localStorage.setItem(key, JSON.stringify(save));
  }, WORLD_KEY);
  await page.reload();
  await page.getByRole('button', { name: 'Continue journey' }).click();
  await page.getByRole('button', { name: 'Visit Rubblegate' }).click();
  await goTo(page, 'Workshop', 'Mods');

  const mods = page.getByRole('region', { name: 'Mods' });
  await mods
    .getByRole('combobox', { name: 'Item' })
    .selectOption({ label: 'Snag: Spear, Light (readied)' });
  await mods.getByRole('combobox', { name: 'Mod' }).selectOption({ label: 'Customized (Craft-1)' });
  await expect(
    mods.getByRole('button', { name: 'Build Customized, dice in crowns (36 crowns)' }),
  ).toBeVisible();
  await mods.getByRole('button', { name: 'Build Customized', exact: true }).click();
  expect(await readJournal(page)).toContain(
    "Fizzwick starts building Customized onto Snag's Spear, Light: 4 days",
  );
  await goTo(page, 'Workshop', 'Upkeep');
  await expect(page.getByRole('region', { name: 'Components' })).toContainText('Cold iron ×1');
  await expect(page.locator('.world-bar')).toContainText('Loot: 2d6');
  await goTo(page, 'Workshop', 'Under way');
  for (let i = 0; i < 4; i++)
    await page.getByRole('button', { name: 'Work a day and sleep at the inn' }).click();
  expect(await readJournal(page)).toContain('Fizzwick finishes Customized on the Spear, Light.');
  await goTo(page, 'Workshop', 'Upkeep');
  const upkeep = page.getByRole('region', { name: 'Maintenance' });
  await expect(upkeep).toContainText('Fizzwick can maintain 4');
  await expect(upkeep).toContainText('Snag: Spear, Light (Customized, readied)');
  await page.screenshot({ path: testInfo.outputPath('mods.png'), fullPage: true });
});

/** Picks the journey back up after changing the autosaved world. */
async function edit(page: Page, change: string) {
  await page.evaluate(
    ([key, body]) => {
      const save = JSON.parse(localStorage.getItem(key as string) as string);
      new Function('save', body as string)(save);
      localStorage.setItem(key as string, JSON.stringify(save));
    },
    [WORLD_KEY, change],
  );
  await page.reload();
  await page.getByRole('button', { name: 'Continue journey' }).click();
}

test('pops up the outcome when a brew fails at the workshop', async ({ page }) => {
  await start(page);
  await edit(
    page,
    `const brewer = save.members.find((m) => m.character.name === 'Fizzwick');
     brewer.character.skills.alchemy = 0;
     save.rng = [0, 0, 0, 1];
     save.projects = [{
       crafter: brewer.id, kind: 'brew', item: 'greater-healing', doses: 1,
       quality: 'normal', daysLeft: 1, town: 'rubblegate', staying: false,
     }];`,
  );
  await page.getByRole('button', { name: 'Visit Rubblegate' }).click();
  await goTo(page, 'Workshop', 'Under way');
  await page.getByRole('button', { name: 'Work a day and sleep at the inn' }).click();
  const line = page.getByRole('button', { name: 'Crafting failed' });
  await line.click();
  const failure = page.getByRole('group', { name: 'Crafting failed' });
  await expect(failure).toContainText('spoils in the pot; the reagents are lost.');
  await failure.getByRole('button', { name: 'Dismiss' }).click();
  await expect(failure).toHaveCount(0);
});

// Phase 10 exit: build a mod from loot dice and components, keep it maintained at camp, and
// commission a magic weapon from a craftsman.
test('builds a mod, keeps it up in camp, and commissions a magic sword', async ({
  page,
}, testInfo) => {
  await start(page);
  // Craft-1 with the Artisan focus makes Fizzwick Craft-2 for mods.
  await edit(
    page,
    `save.members[1].character.skills.craft = 1;
     save.loot = [{ count: 29, sides: 6 }];
     save.components = { 'cold-iron': 2, 'ooze-essence': 1 };
     save.purse = 1000;`,
  );
  await page.getByRole('button', { name: 'Visit Rubblegate' }).click();
  await goTo(page, 'Workshop', 'Mods');
  const mods = page.getByRole('region', { name: 'Mods' });
  await mods
    .getByRole('combobox', { name: 'Item' })
    .selectOption({ label: 'Snag: Spear, Light (readied)' });
  await mods.getByRole('combobox', { name: 'Mod' }).selectOption({ label: 'Razor Edge (Craft-2)' });
  await mods.getByRole('button', { name: 'Build Razor Edge', exact: true }).click();
  expect(await readJournal(page)).toContain(
    "Fizzwick starts building Razor Edge onto Snag's Spear, Light: 7 days",
  );
  await goTo(page, 'Workshop', 'Under way');
  for (let i = 0; i < 7; i++)
    await page.getByRole('button', { name: 'Work a day and sleep at the inn' }).click();
  expect(await readJournal(page)).toContain('Fizzwick finishes Razor Edge on the Spear, Light.');

  // A night out in the plains keeps it working.
  await edit(page, `save.position = { col: 4, row: 8 }; save.visited.push('4,8');`);
  await page.locator('[data-hex="4,7"]').click();
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await page
    .getByRole('region', { name: 'Quarter plan' })
    .getByRole('radio', { name: 'Camp' })
    .click();
  await page.keyboard.press('Escape');
  const date = await page.locator('.world-bar .date').innerText();
  for (let q = 0; q < 6 && (await page.locator('.world-bar .date').innerText()) === date; q++) {
    const encounter = page.getByRole('region', { name: 'Encounter' });
    if (await encounter.isVisible()) {
      await encounter.getByRole('button', { name: /^(Fight|Attack them)$/ }).click();
      await page.getByRole('button', { name: 'Auto-resolve' }).click();
      await page.getByRole('button', { name: 'Back to the map' }).click();
    }
    await page.getByRole('button', { name: /^(Hike|Camp) for the quarter$/ }).click();
  }
  expect(await readJournal(page)).not.toContain('stop working');
  await edit(page, `save.position = { col: 3, row: 8 };`);
  await page.getByRole('button', { name: 'Visit Rubblegate' }).click();
  await goTo(page, 'Shop', 'Pack');
  const snag = page.getByRole('region', { name: "Snag's pack" });
  await expect(await pickRow(page, 'Spear, Light (Razor Edge, readied)', snag)).toBeVisible();

  // Hagen forges a +1 long sword from cold iron and ooze essence, ready a month later.
  await page.getByRole('tab', { name: 'Craftsman' }).click();
  await page.getByRole('button', { name: 'Call on Hagen the Smith' }).click();
  await goTo(page, 'Craftsman', 'Commission');
  const jobs = page.getByRole('region', { name: 'Commissions' });
  await jobs.getByRole('combobox', { name: 'Item' }).selectOption({ label: 'Sword, Long' });
  await expect(
    jobs.getByRole('button', { name: /^Commission \(100 crowns, 7 days\)/ }),
  ).toBeVisible();
  await jobs.getByRole('combobox', { name: 'Bonus' }).selectOption({ label: '+1' });
  await jobs.getByRole('button', { name: /^Commission \(300 crowns, 30 days/ }).click();
  expect(await readJournal(page)).toContain(
    'Hagen the Smith takes on a Sword, Long +1: ready in 30 days.',
  );
  await goTo(page, 'Craftsman', 'Ordered');
  const ordered = page.getByRole('region', { name: 'Ordered' });
  await pickRow(page, 'Sword, Long +1: ready in 30 days', ordered);
  await edit(page, `save.day += 30;`);
  await page.getByRole('button', { name: 'Visit Rubblegate' }).click();
  await page.getByRole('tab', { name: 'Craftsman' }).click();
  await page.getByRole('button', { name: 'Call on Hagen the Smith' }).click();
  await goTo(page, 'Craftsman', 'Ordered');
  const ready = await pickRow(page, 'Sword, Long +1: ready', ordered);
  await ready.getByRole('button', { name: 'Collect for Snag' }).click();
  expect(await readJournal(page)).toContain(
    'Snag collects the Sword, Long +1 from Hagen the Smith.',
  );
  await page.screenshot({ path: testInfo.outputPath('craftsman.png'), fullPage: true });
});

test('works on a town brew with only the alchemist’s kit on the road', async ({ page }) => {
  await start(page);
  await edit(
    page,
    `const brewer = save.members[1].character;
    brewer.skills.alchemy = 0;
    brewer.inventory = [{ id: 'alchemists-kit', quantity: 1, location: 'stowed' }];
    save.components = { 'spore-essence': 1 };`,
  );
  const plan = page.getByRole('region', { name: 'Quarter plan' });
  const activity = plan.getByRole('combobox', { name: 'Fizzwick' });
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await expect(activity).toHaveAccessibleDescription(/Start one in a settlement/);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Visit Rubblegate' }).click();
  await goTo(page, 'Workshop', 'Brew');
  await page
    .getByRole('region', { name: 'Brew' })
    .getByRole('button', { name: /^Start/ })
    .click();
  await page.getByRole('button', { name: 'Back to the map' }).click();
  await page.locator('[data-hex="4,8"]').click();
  await page.getByRole('button', { name: 'Hike for the quarter' }).click();
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await expect(activity.locator('option:checked')).toHaveText('Brew');
  await expect(activity).toHaveAccessibleDescription(/Healing Draught, 7 days left/);
  await plan.getByRole('button', { name: 'Camp for the quarter' }).click();
  expect(
    await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) as string).projects[0].daysLeft,
      WORLD_KEY,
    ),
  ).toBe(6.5);
});

test('describes the brew picked, before the party pays for it', async ({ page }) => {
  await start(page);
  // Fizzwick takes up alchemy.
  await page.evaluate((key) => {
    const save = JSON.parse(localStorage.getItem(key) as string);
    save.members.find(
      (m: { character: { name: string } }) => m.character.name === 'Fizzwick',
    ).character.skills.alchemy = 0;
    localStorage.setItem(key, JSON.stringify(save));
  }, WORLD_KEY);
  await page.reload();
  await page.getByRole('button', { name: 'Continue journey' }).click();
  await page.getByRole('button', { name: 'Visit Rubblegate' }).click();
  await goTo(page, 'Workshop', 'Brew');
  const brew = page.getByRole('region', { name: 'Brew' });
  await expect(brew).toContainText('Healing Draught: A red, bitter draught that knits flesh');
  await brew.getByRole('combobox', { name: /^Brew(?!er)/ }).selectOption({ label: 'Waking Tonic' });
  await expect(brew).toContainText('Waking Tonic: A hot, peppery tonic');
  await brew.getByRole('combobox', { name: /^Brew(?!er)/ }).selectOption({ label: 'Antidote' });
  await expect(brew).toContainText('Antidote: A sharp, chalky draught that neutralizes');
});

// Crafters like PCs: the party's own sanctum in Rubblegate opens a wizard of the nearest wizard's
// tradition, who writes a scroll to order; Hagen offers mastercrafted and modded work.
test('orders a scroll from a wizard, and prices a smith’s mastercrafted, modded work', async ({
  page,
}, testInfo) => {
  await start(page);
  await edit(
    page,
    `save.purse = 3000;
     save.components = { 'beast-hide': 1, 'spore-essence': 1 };
     save.majorProjects['inst-sanctum-westhold'] = { renown: 0, bought: 0, done: 0, daysLeft: null,
       help: [], trouble: null, shutUntil: null, specialist: 'Ama Quill' };`,
  );
  await page.getByRole('button', { name: 'Visit Rubblegate' }).click();
  await page.getByRole('tab', { name: 'Wizard' }).click();
  await page.getByRole('button', { name: 'Call on Ama Quill' }).click();
  await goTo(page, 'Wizard', 'About');
  await expect(page.getByText(/A level 7 high magic wizard: spells up to level 4/)).toBeVisible();
  await goTo(page, 'Wizard', 'To order');
  const order = page.getByRole('region', { name: 'Make to order' });
  await order
    .getByRole('combobox', { name: 'Spell' })
    .selectOption({ label: 'The Coruscating Coffin (1)' });
  await order
    .getByRole('button', { name: /^Order \(20 crowns, 7 days, 1 hide, 1 essence\)/ })
    .click();
  expect(await readJournal(page)).toContain(
    'Ama Quill takes on a Scroll of The Coruscating Coffin: ready in 7 days.',
  );
  await order.getByRole('combobox', { name: 'Item' }).selectOption({ label: 'Rod of Warding' });
  await expect(order.getByRole('button', { name: /^Order \(300 crowns, 30 days\)/ })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('wizard.png'), fullPage: true });

  await page.getByRole('tab', { name: 'Craftsman' }).click();
  await page.getByRole('button', { name: 'Call on Hagen the Smith' }).click();
  await goTo(page, 'Craftsman', 'Commission');
  const jobs = page.getByRole('region', { name: 'Commissions' });
  await jobs.getByRole('combobox', { name: 'Item' }).selectOption({ label: 'Sword, Long' });
  await jobs.getByRole('checkbox', { name: 'Mastercrafted' }).check();
  await jobs.getByRole('combobox', { name: 'Mod' }).selectOption({ label: 'Balanced Fittings' });
  await expect(
    jobs.getByRole('button', { name: /^Commission \(1,?174 crowns, 21 days\)/ }),
  ).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('smith.png'), fullPage: true });
});
