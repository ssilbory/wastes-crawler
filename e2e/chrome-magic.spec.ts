import { expect, test, type Page } from '@playwright/test';
import { checkStreetMotion } from './street-life.ts';

// Chrome Wastes magic (phases 8a to 8g): the Graced, spells, summoning, magic items, the magical
// world, and foe casters, through the screens.
const ROSTER =
  '{"kind":"chrome-wastes-roster","operators":[{"version":10,"id":"grace","name":"Grace","goal":"Get a car","level":3,"xp":0,"scores":{"str":14,"dex":12,"con":11,"int":10,"wis":9,"cha":7},"modifierBonuses":{},"underdog":false,"magic":true,"spells":[],"prepared":[],"designs":[],"arts":["alacrity-basic","blades-of-will"],"artSkill":null,"darkArts":[],"background":"soldier","skills":{"shoot":0,"exert":0,"notice":1,"stab":0,"drive":0},"edges":["graced","on-target"],"prodigy":null,"foci":[{"id":"alert","level":1}],"cyber":[],"syndromes":[],"alienation":0,"maxHp":20,"hp":20,"worn":"street-leathers","inventory":[{"kind":"armor","id":"street-leathers","quantity":1},{"kind":"weapon","id":"knife","quantity":1},{"kind":"weapon","id":"rifle","quantity":1}],"cash":210,"drones":[],"deck":null,"programs":[],"loaded":[],"skillPoints":0,"skillCredit":{},"boosts":0,"pendingFoci":0,"pendingEdges":0,"vehicles":[]},{"version":10,"id":"mox","name":"Mox","goal":"Get a car","level":3,"xp":0,"scores":{"str":14,"dex":12,"con":11,"int":10,"wis":9,"cha":7},"modifierBonuses":{},"underdog":false,"magic":true,"spells":["blast","stun","bless","mend-machine"],"prepared":["blast","bless"],"designs":[],"arts":[],"artSkill":null,"darkArts":[],"background":"soldier","skills":{"shoot":0,"exert":0,"notice":1,"stab":0,"drive":0,"cast":0},"edges":["spellcaster","on-target"],"prodigy":null,"foci":[{"id":"alert","level":1}],"cyber":[],"syndromes":[],"alienation":0,"maxHp":20,"hp":20,"worn":"street-leathers","inventory":[{"kind":"armor","id":"street-leathers","quantity":1},{"kind":"weapon","id":"knife","quantity":1},{"kind":"weapon","id":"rifle","quantity":1}],"cash":210,"drones":[],"deck":null,"programs":[],"loaded":[],"skillPoints":0,"skillCredit":{},"boosts":0,"pendingFoci":0,"pendingEdges":0,"vehicles":[]},{"version":10,"id":"sid","name":"Sid","goal":"Get a car","level":3,"xp":0,"scores":{"str":14,"dex":12,"con":11,"int":10,"wis":9,"cha":7},"modifierBonuses":{},"underdog":false,"magic":true,"spells":[],"prepared":[],"designs":[{"id":"wolf","name":"Wolf","form":"physical-form-i","powers":["violent-will"]}],"arts":[],"artSkill":null,"darkArts":[],"background":"soldier","skills":{"shoot":0,"exert":0,"notice":1,"stab":0,"drive":0,"summon":0},"edges":["summoner","on-target"],"prodigy":null,"foci":[{"id":"alert","level":1}],"cyber":[],"syndromes":[],"alienation":0,"maxHp":20,"hp":20,"worn":"street-leathers","inventory":[{"kind":"armor","id":"street-leathers","quantity":1},{"kind":"weapon","id":"knife","quantity":1},{"kind":"weapon","id":"rifle","quantity":1}],"cash":210,"drones":[],"deck":null,"programs":[],"loaded":[],"skillPoints":0,"skillCredit":{},"boosts":0,"pendingFoci":0,"pendingEdges":0,"vehicles":[]}]}';
const WORLD = 'wastes-crawler.chrome.world';

async function withRoster(page: Page) {
  await page.addInitScript((roster) => {
    localStorage.setItem('wastes-crawler.chrome.operators', roster);
  }, ROSTER);
}

/** Starts a game with these operators, magic on, in the wastes or the magical world. */
async function rollOut(page: Page, seed: string, names: string[], magicWorld = false) {
  await page.goto(`/#/chrome/wastes/seed/${seed}`);
  if (magicWorld) await page.getByRole('radio', { name: /The magical world/ }).check();
  else await page.getByRole('checkbox', { name: /^Magic:/ }).check();
  for (const n of names) await page.getByRole('checkbox', { name: new RegExp(`^${n}`) }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
}

/** Changes the saved game, then reloads it. */
async function editWorld(page: Page, patch: string) {
  await page.evaluate(
    ({ key, code }) => {
      const w = JSON.parse(localStorage.getItem(key) as string);
      new Function('w', code)(w);
      localStorage.setItem(key, JSON.stringify(w));
    },
    { key: WORLD, code: patch },
  );
  await page.reload();
}

test('makes a Graced orc, the race and the arts on the sheet', async ({ page }) => {
  await page.goto('/#/chrome/new');
  await page.getByRole('checkbox', { name: /^Magic:/ }).check();
  await page.getByRole('button', { name: /^Place 14/ }).click();
  const scores = {
    Strength: '14',
    Dexterity: '12',
    Constitution: '11',
    Intelligence: '10',
    Wisdom: '9',
    Charisma: '7',
  };
  for (const [name, value] of Object.entries(scores))
    await page.getByRole('combobox', { name }).selectOption(value);
  await page.getByRole('button', { name: /Next: Background/ }).click();
  await page.getByRole('combobox', { name: 'Background' }).selectOption('orc');
  await expect(page.getByText(/Ferocity: \+1 damage and Shock/)).toBeVisible();
  await page.getByRole('combobox', { name: 'Learning pick 1' }).selectOption({ label: 'Exert' });
  await page.getByRole('combobox', { name: 'Learning pick 2' }).selectOption({ label: 'Punch' });
  await page.getByRole('button', { name: /Next: Edges/ }).click();
  await page.getByRole('combobox', { name: 'Edge 1' }).selectOption('graced');
  await page.getByRole('combobox', { name: 'Edge 2' }).selectOption('on-target');
  await page.getByRole('combobox', { name: 'On Target bonus skill' }).selectOption('shoot');
  await page.getByRole('checkbox', { name: /Hand of Doom/ }).check();
  await page.getByRole('checkbox', { name: /Brazen Thews/ }).check();
  await expect(
    page.getByText('Graced: arts (2 of 2 art points; the rest are saved)'),
  ).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Skin of Steel/ })).toBeDisabled();
  const sheet = page.getByRole('region', { name: 'Operator sheet' });
  await expect(sheet).toContainText('Orc');
  await expect(sheet).toContainText('Arts: Hand of Doom, Brazen Thews');
});

test('a Graced conjures a blade and calls on Alacrity in a skirmish', async ({ page }) => {
  await withRoster(page);
  await page.goto('/#/chrome/skirmish/seed/e2e-2');
  await page.getByRole('checkbox', { name: 'Grace' }).check();
  await page.getByRole('combobox', { name: 'Starting range' }).selectOption('close');
  await page.getByRole('button', { name: 'Fight' }).click();
  const orders = page.getByRole('region', { name: "Grace's orders" });
  const arts = orders.getByRole('group', { name: 'Arts' });
  // Combat, spells, summoning, and arts each have a tab (Sam's ask, 2026-11-29).
  const artsTab = page
    .getByRole('tablist', { name: "Grace's orders" })
    .getByRole('tab', { name: 'Arts' });
  const combatTab = page
    .getByRole('tablist', { name: "Grace's orders" })
    .getByRole('tab', { name: 'Combat' });
  await artsTab.click();
  await expect(arts.getByRole('button', { name: 'Reflexes (1 left)' })).toBeDisabled();
  await arts
    .getByRole('combobox', { name: 'Blade of will' })
    .selectOption({ label: 'Sword of will' });
  await arts.getByRole('button', { name: 'Conjure' }).click();
  const log = page.getByRole('region', { name: 'Fight log' });
  await expect(log).toContainText('Grace conjures a Sword of will.');
  await combatTab.click();
  await expect(orders.getByRole('button', { name: /^Sword of will/ })).toBeVisible();
  await orders.getByRole('button', { name: 'Take cover' }).click();
  await orders.getByRole('button', { name: 'Total defense' }).click();
  await expect(orders.getByRole('heading', { level: 2 })).toContainText('Main spent');
  await artsTab.click();
  await arts.getByRole('button', { name: 'Reflexes (1 left)' }).click();
  await expect(log).toContainText('Grace moves in a blur: another action.');
  await expect(orders.getByRole('heading', { level: 2 })).toContainText('Main ready');
  await expect(arts.getByRole('button', { name: 'Reflexes (0 left)' })).toBeDisabled();
});

test('a summoner calls up a spirit mid-fight', async ({ page }) => {
  await withRoster(page);
  await page.goto('/#/chrome/skirmish/seed/e2e-2');
  await page.getByRole('checkbox', { name: 'Sid' }).check();
  await page.getByRole('button', { name: 'Fight' }).click();
  await page
    .getByRole('tablist', { name: "Sid's orders" })
    .getByRole('tab', { name: 'Summons' })
    .click();
  const spirits = page
    .getByRole('region', { name: "Sid's orders" })
    .getByRole('group', { name: 'Spirits' });
  await expect(spirits).toContainText('Summoner Effort');
  await spirits.getByRole('button', { name: 'Summon' }).click();
  await expect(page.getByRole('region', { name: 'Fight log' })).toContainText(
    "Sid calls up Sid's Wolf spirit.",
  );
  await expect(page.getByRole('region', { name: 'Your crew' })).toContainText("Sid's Wolf spirit");
});

test('the Graced buy arts and mages cast between fights at the rig', async ({ page }) => {
  await withRoster(page);
  await rollOut(page, 'magic-rig', ['Grace', 'Mox']);
  await page.getByRole('button', { name: 'Crew and rig' }).click();
  const magic = page.getByRole('region', { name: 'Magic' });
  const grace = magic.getByRole('group', { name: "Grace's arts" });
  await expect(grace).toContainText('Grace: 1 art points free (4 earned)');
  await grace.getByRole('combobox', { name: 'New art' }).selectOption({ label: 'Spiritbane (1)' });
  await grace.getByRole('button', { name: 'Master it' }).click();
  const log = page.getByRole('region', { name: 'Road log' });
  await expect(log).toContainText('Grace masters Spiritbane.');
  await expect(grace).toContainText('Grace: 0 art points free');
  // Mend Machine on the battered rig, once it's prepared.
  await editWorld(page, 'w.rig.hp = 5;');
  await page.getByRole('button', { name: 'Crew and rig' }).click();
  const mox = magic.getByRole('group', { name: "Mox's spells" });
  await mox.getByRole('checkbox', { name: /Blast/ }).uncheck();
  await mox.getByRole('checkbox', { name: /Mend Machine/ }).check();
  await mox.getByRole('button', { name: 'Prepare these' }).click();
  await mox.getByRole('button', { name: /Cast Mend Machine on the rig/ }).click();
  await expect(log).toContainText(/Mox mends the rig for \d+\./);
});

test('identifies, links, and fires a wand at a foe', async ({ page }) => {
  await withRoster(page);
  await rollOut(page, 'magic-items', ['Mox', 'Grace']);
  await editWorld(
    page,
    `w.stash.magic = [{ uid: 'magic-1', item: 'wand-stun', identified: false, linked: null, charges: 4 },
      { uid: 'magic-2', item: 'mending-draught', identified: true, linked: null, charges: null }];
     w.crew = w.crew.map((o) => ({ ...o, hp: 1 }));`,
  );
  await page.getByRole('button', { name: 'Crew and rig' }).click();
  const items = page.getByRole('region', { name: 'Magic items' });
  await expect(items).toContainText('an unknown wand');
  await items.getByRole('combobox', { name: 'Who' }).selectOption({ label: 'Mox' });
  await items
    .getByRole('listitem')
    .filter({ hasText: 'an unknown wand' })
    .getByRole('button', { name: 'Identify' })
    .click();
  const log = page.getByRole('region', { name: 'Road log' });
  await expect(log).toContainText('Mox studies an unknown wand: it’s Wand of Stunning.');
  await items
    .getByRole('listitem')
    .filter({ hasText: 'Wand of Stunning' })
    .getByRole('button', { name: 'Link' })
    .click();
  await expect(items).toContainText('Wand of Stunning (4 charges) · linked to Mox');
  await items
    .getByRole('listitem')
    .filter({ hasText: 'Mending Draught' })
    .getByRole('button', { name: 'Drink' })
    .click();
  await expect(log).toContainText(/Mox drinks Mending Draught, healing \d+\./);
  // A gang member waits on the road: fire the wand at them.
  await editWorld(
    page,
    'w.encounter = { entry: 1, count: 1, hostile: true, scouted: false, caught: false };',
  );
  await page
    .getByRole('group', { name: 'Encounter' })
    .getByRole('button', { name: 'Fight on foot', exact: true })
    .click();
  await page.getByRole('group', { name: 'Acting' }).getByRole('button', { name: /^Mox/ }).click();
  await page
    .getByRole('tablist', { name: "Mox's orders" })
    .getByRole('tab', { name: 'Spells' })
    .click();
  const wands = page
    .getByRole('region', { name: "Mox's orders" })
    .getByRole('group', { name: 'Wands' });
  await expect(wands.getByRole('combobox', { name: 'Wand' })).toContainText('Wand of Stunning (4)');
  await wands.getByRole('button', { name: 'Fire wand' }).click();
  await expect(page.getByRole('region', { name: 'Fight log' })).toContainText(
    'Mox fires Wand of Stunning at Gang Member 1.',
  );
});

test('visits Last Haven beneath the dead arcology', async ({ page }) => {
  await withRoster(page);
  await rollOut(page, 'magic-world', ['Sid'], true);
  await page
    .getByRole('navigation', { name: 'Screens' })
    .getByRole('button', { name: 'Last Haven' })
    .click();
  const heading = page.getByRole('heading', { name: 'Last Haven', exact: true });
  await checkStreetMotion(heading, '.haven-wisp');
  await expect(heading).toHaveScreenshot('last-haven-desktop.png');
  await page.setViewportSize({ width: 390, height: 680 });
  await expect(heading).toHaveScreenshot('last-haven-phone.png');
  await expect(page.getByRole('button', { name: 'Fill up' })).toBeInViewport();
  await expect(page.getByRole('region', { name: 'Street doc' })).toContainText('Mother Agathe');
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(heading).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Map', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'The Blighted Edge: day 1' })).toBeVisible();
});

test('starts in the magical world and banishes a foe summoner’s spirit', async ({ page }) => {
  await withRoster(page);
  await rollOut(page, 'magic-world', ['Sid'], true);
  await expect(page.getByRole('heading', { name: 'The Blighted Edge: day 1' })).toBeVisible();
  // Back in the wastes' tables: a street summoner and its hound.
  await editWorld(
    page,
    "w.map = 'city-edge'; w.position = { col: 2, row: 12 }; w.encounter = { entry: 8, count: 1, hostile: true, scouted: false, caught: false };",
  );
  await expect(page.getByRole('group', { name: 'Encounter' })).toContainText('Street Summoner');
  await page
    .getByRole('group', { name: 'Encounter' })
    .getByRole('button', { name: 'Fight on foot', exact: true })
    .click();
  await expect(page.getByRole('region', { name: 'Foes' })).toContainText(
    "Street Summoner 1's Hound spirit",
  );
  await page
    .getByRole('tablist', { name: "Sid's orders" })
    .getByRole('tab', { name: 'Summons' })
    .click();
  const spirits = page
    .getByRole('region', { name: "Sid's orders" })
    .getByRole('group', { name: 'Spirits' });
  await spirits.getByRole('button', { name: "Banish Street Summoner 1's Hound spirit" }).click();
  await expect(page.getByRole('region', { name: 'Fight log' })).toContainText(
    /Sid (tears at|tries to banish) Street Summoner 1's Hound spirit/,
  );
});
