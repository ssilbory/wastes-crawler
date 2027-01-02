import { readJournal } from './journal.ts';
import { expect, test, type Page } from '@playwright/test';
import { edit, startAtBarrow, WORLD_KEY } from './barrow.ts';
import { inWindow } from './windows.ts';

// Phase 7: go down into the Old Barrow from the hex map, walk both levels in first person, and climb
// back out. The movement rules are covered by unit tests; the screenshots pin the renderer.

// A MacBook-sized window, where the view has room to draw at its full 640x480, so the screenshots
// compare unscaled pixels.
test.use({ viewport: { width: 1440, height: 900 } });

/** Presses movement keys in order: w forward, s back, a/d turn, q/e step aside. */
async function keys(page: Page, moves: string) {
  for (const k of moves) await page.keyboard.press(k);
}

// Sam's ask: Space enters the dungeon here and takes the stairs, and the bar shows the rations.
test('enters with Space, shows the rations, and climbs out with Space', async ({ page }) => {
  await startAtBarrow(page);
  const bar = page.locator('.world-bar');
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press(' ');
  await expect(bar).toContainText('The Upper Barrow, facing north');
  await expect(bar).toContainText(/Rations: (d\d+|none)/);
  await expect(page.getByRole('button', { name: 'Climb out of The Old Barrow' })).toBeVisible();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press(' ');
  await expect(page.getByRole('group', { name: 'Overland map' })).toBeVisible();
});

test('enters the barrow from the hex map, walks both levels, and climbs out', async ({ page }) => {
  await startAtBarrow(page);
  await expect(page.locator('[data-hex="5,10"] .dungeon')).toBeVisible();
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();

  const view = page.getByRole('img', { name: 'Dungeon view' });
  const bar = page.locator('.world-bar');
  await expect(bar).toContainText('The Upper Barrow, facing north');
  const stage = await page.locator('.dungeon-main').boundingBox();
  const viewBox = await view.boundingBox();
  const minimap = await page.getByRole('button', { name: 'Expand dungeon map' }).boundingBox();
  if (!stage || !viewBox || !minimap) throw new Error('Dungeon scene did not render');
  expect(viewBox.height).toBeGreaterThan(484);
  expect(viewBox.height).toBeCloseTo(stage.height, 0);
  expect(minimap.width).toBe(168);
  expect(minimap.x).toBeGreaterThan(viewBox.x + viewBox.width);
  await expect(view).toHaveScreenshot('barrow-entry.png');
  // A turn or a step shrinks and slides the scene; the frame clips it as it moves, so the dark
  // shows round its edges and nothing past them. The pixel view (docs/presentation-plan.md, V8)
  // draws only what lies inside the frame; the frame hides the rest.
  await expect(view).toHaveCSS('overflow', 'hidden');
  await expect(view.locator('.scene canvas').first()).toBeVisible();

  // Up the corridor to the door of the first room.
  await keys(page, 'wwwww');
  await expect(view).toHaveScreenshot('barrow-door.png');
  await page.getByRole('button', { name: 'Forward' }).click();
  await page.getByRole('button', { name: 'Turn left' }).click();
  await expect(bar).toContainText('facing west');
  await page.getByRole('button', { name: 'Forward' }).click();
  await expect(page.locator('.bump')).toHaveText('');
  await page.getByRole('button', { name: 'Forward' }).click();
  await expect(page.locator('.bump')).toHaveText('A wall blocks the way.');

  // Back to the corridor and down it, then east along the lower corridor, north through the door, and on to the stairs.
  await keys(page, 'ddwdwwwwww');
  await expect(bar).toContainText('facing south');
  await keys(page, 'awwwwwwawwwwwdwwawww');
  await expect(bar).toContainText('The Upper Barrow, facing north');
  await page.getByRole('button', { name: 'Expand dungeon map' }).click();
  await expect(page.getByRole('img', { name: 'Map of The Upper Barrow' })).toHaveScreenshot(
    'barrow-upper-map.png',
    { threshold: 0.05 },
  );
  await page.getByRole('button', { name: 'Close map' }).click();
  // The way to another level stands above Search (Sam's ask).
  await expect(page.getByRole('group', { name: 'Explore' }).getByRole('button').first()).toHaveText(
    'Take the stairs to The Lower Barrow',
  );
  await page.getByRole('button', { name: 'Take the stairs to The Lower Barrow' }).click();
  await expect(bar).toContainText('The Lower Barrow, facing south');
  await expect(view).toHaveScreenshot('barrow-lower.png');

  // The descent survives a reload.
  await page.reload();
  await page.getByRole('button', { name: 'Continue journey' }).click();
  await expect(bar).toContainText('The Lower Barrow, facing south');
  await page.getByRole('button', { name: 'Take the stairs to The Upper Barrow' }).click();
  await expect(bar).toContainText('The Upper Barrow, facing west');

  await keys(page, 'awwwdwwawwwwwdwwwwww');
  await page.getByRole('button', { name: 'Climb out of The Old Barrow' }).click();
  await expect(page.getByRole('group', { name: 'Overland map' })).toBeVisible();
  expect(await readJournal(page)).toContain('The party climbs out of The Old Barrow.');

  // Going back down, the party still has its map (docs/rules-adaptation.md, Charts).
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  await expect(bar).toContainText('The Upper Barrow, facing north');
  // The day's notices can pop up over the map, and the strain window waits to be dismissed:
  // close them, as a player would, since they're not what this checks.
  const close = page.locator('.toasts').getByRole('button', { name: 'Dismiss' });
  while ((await close.count()) > 0) await close.first().click();
  await page.getByRole('button', { name: 'Expand dungeon map' }).click();
  await expect(page.getByRole('img', { name: 'Map of The Upper Barrow' })).toHaveScreenshot(
    'barrow-upper-map-again.png',
    { threshold: 0.05 },
  );
});

// Phase 8a: exploration turns, light, wandering encounters, camping, and darkness.
test('fights a wanderer, camps on a safe square, and goes dark', async ({ page }, testInfo) => {
  await startAtBarrow(page);
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  const bar = page.locator('.world-bar');
  await expect(bar).toContainText('Turn 1, step 1 of 12');
  await expect(bar).toContainText('Torch (d6); 1 torch spare');
  await page.getByRole('button', { name: 'Forward' }).click();
  await expect(bar).toContainText('Turn 1, step 2 of 12');

  // Three turns in, something comes out of the dark.
  await edit(
    page,
    `save.dungeon.turn = 3;
     save.encounter = {
       enemies: [['predator-small-vicious']], nature: 'hostile', reaction: 'expected',
       parleyed: false, captive: null, offer: null, quest: null, hostile: true, spotted: false,
       text: 'Something small and vicious scuttles out of the dark.',
     };`,
  );
  const encounter = page.getByRole('region', { name: 'Encounter' });
  await expect(encounter).toContainText('scuttles out of the dark');
  // The encounter replaces the movement pad. The keys still try to move.
  await page.keyboard.press('w');
  await expect(page.locator('.bump')).toHaveText('Settle the encounter first.');
  await page.screenshot({ path: testInfo.outputPath('dungeon-encounter.png'), fullPage: true });
  await encounter.getByRole('button', { name: 'Fight' }).click();
  await page.getByRole('button', { name: 'Auto-resolve' }).click();
  // A won fight's log ends with the XP it earns.
  await expect(page.locator('.fight')).toContainText(/fight: \d+(\.\d+)? XP each\./);
  await page.getByRole('button', { name: 'Back to the dungeon' }).click();
  // The fight and the first aid after it take a turn each.
  await expect(bar).toContainText('Turn 6, step 2 of 12');

  // The first room of the lower level is safe to camp in.
  await edit(page, `Object.assign(save.dungeon, { level: 'barrow-lower', at: { x: 1, y: 1 } });`);
  await page.getByRole('button', { name: 'Camp', exact: true }).click();
  const camp = page.getByRole('region', { name: 'Camp' });
  await expect(camp).toBeVisible();
  await camp.getByRole('button', { name: 'Camp for the quarter' }).click();
  expect(await readJournal(page)).toContain('The party camps.');

  // With every torch gone, the party sees and maps nothing.
  await edit(
    page,
    `Object.assign(save.light, { lit: null, torch: 0, kitTorches: 0 });
     save.encounter = null;
     Object.assign(save.dungeon, { level: 'barrow-upper', at: { x: 1, y: 8 }, facing: 'n' });`,
  );
  await expect(bar).toContainText('No light; 0 torches spare');
  const view = page.getByRole('img', { name: 'Dungeon view' });
  await expect(view).toContainText('Pitch dark');
  await expect(view).toHaveScreenshot('barrow-dark.png');
});

// Phase 8b: Search for a secret door, and a known trap to disarm.
test('searches out the secret closet and works on a known trap', async ({ page }, testInfo) => {
  await startAtBarrow(page);
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  await edit(page, `Object.assign(save.dungeon, { at: { x: 2, y: 1 }, facing: 'e' });`);
  const searchButton = page.getByRole('button', { name: 'Search (1 turn)' });
  for (let i = 0; i < 10 && !(await readJournal(page)).includes('finds a secret door'); i++)
    await searchButton.click();
  expect(await readJournal(page)).toContain('finds a secret door');
  await page.getByRole('button', { name: 'Forward' }).click();
  const view = page.getByRole('img', { name: 'Dungeon view' });
  await expect(view).toHaveScreenshot('barrow-secret-door.png');
  await page.getByRole('button', { name: 'Forward' }).click();
  await expect(page.locator('.bump')).toHaveText(' ');
  await expect(page.getByRole('button', { name: 'Camp', exact: true })).toBeVisible();

  await edit(
    page,
    `save.encounter = null;
     Object.assign(save.dungeon, { at: { x: 4, y: 7 }, facing: 'n' });
     save.dungeon.traps = { 'barrow-upper': { '4,6': 'noticed' } };`,
  );
  await expect(view).toHaveScreenshot('barrow-trap.png');
  await page.getByRole('button', { name: 'Forward' }).click();
  await expect(page.locator('.bump')).toHaveText('The dart trap lies ahead.');
  // Sam's ask: the trap's options come above the rest.
  const explore = page.getByRole('group', { name: 'Explore' });
  await expect(explore.getByRole('button')).toHaveText([
    'Disarm the dart trap (1 turn)',
    'Step onto the dart trap',
    'Search (1 turn)',
    'Journal',
    'Keys',
  ]);
  await explore.screenshot({ path: testInfo.outputPath('trap-first.png') });
  await page.getByRole('button', { name: 'Disarm the dart trap (1 turn)' }).click();
  await expect(page.locator('.work-result')).toHaveText(
    /(disarms|can't work out|fumbles) the dart trap/,
  );
  expect(await readJournal(page)).toMatch(/(disarms|can't work out|fumbles) the dart trap/);
});

// Presentation V1: a wall dug through by magic shows a ragged hole, not a gap, and can be walked.
test('shows a wall dug through by magic as a ragged hole', async ({ page }) => {
  await startAtBarrow(page);
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  await edit(
    page,
    `save.encounter = null;
     Object.assign(save.dungeon, { at: { x: 5, y: 8 }, facing: 'e' });
     save.dungeon.dug = { 'barrow-upper': ['5,8,n', '8,8,w'] };`,
  );
  const view = page.getByRole('img', { name: 'Dungeon view' });
  await expect(view).toHaveScreenshot('barrow-breach.png');
  await keys(page, 'a');
  await page.getByRole('button', { name: 'Forward' }).click();
  await expect(page.locator('.bump')).toHaveText(' ');
});

test('shows a notice on picking up a quest item', async ({ page }) => {
  await startAtBarrow(page);
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  await edit(
    page,
    `save.quests['barrow-torc'] = { status: 'active', step: 2, acceptedDay: 0 };
     Object.assign(save.dungeon, { at: { x: 4, y: 0 }, facing: 'e' });`,
  );
  const notice = page.getByRole('group', { name: 'Quest item found' });
  await expect(notice).toBeHidden();
  await page.getByRole('button', { name: 'Forward' }).click();
  await expect(notice).toContainText(
    "The Barrow-King's Torc: the party takes the barrow-king's torc.",
  );
  await notice.getByRole('button', { name: 'Dismiss' }).click();
  await expect(notice).toBeHidden();
});

test('tends a PC a trap brings down, as after a fight', async ({ page }) => {
  await startAtBarrow(page);
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  // Grukk, without the Die Hard that would stabilize him on its own.
  await edit(
    page,
    `Object.assign(save.dungeon, { at: { x: 4, y: 7 }, facing: 'n' });
     save.dungeon.traps = { 'barrow-upper': { '4,6': 'noticed' } };
     const grukk = save.members.find((m) => m.character.name === 'Grukk').character;
     grukk.hp.current = 1;
     grukk.foci = grukk.foci.filter((f) => f.id !== 'die-hard');`,
  );
  await page.getByRole('button', { name: 'Step onto the dart trap' }).click();
  // The fallen are tended on the fight screen, Heal checks and healing magic and all.
  await expect(page.locator('.fight')).toContainText('Grukk falls, mortally wounded.');
  const result = page.getByRole('status').filter({ hasText: /^(The fallen live|1 dead)\.$/ });
  await expect(result).toBeVisible();
  const saved = (await result.innerText()).startsWith('The fallen live');
  await page.getByRole('button', { name: 'Back to the dungeon' }).click();
  const party = page.getByRole('region', { name: 'Party' });
  if (saved) await expect(party).toContainText('Frail');
  else expect(await readJournal(page)).toContain('Grukk dies.');
});

/** Fights out any pending encounters with auto-resolve, until the way is clear. */
async function settle(page: Page) {
  const encounter = page.getByRole('region', { name: 'Encounter' });
  const view = page.getByRole('img', { name: 'Dungeon view' });
  for (;;) {
    // The dungeon comes back once the fight's XP simulation has finished.
    await expect(view).toBeVisible();
    if (!(await encounter.isVisible())) return;
    await encounter.getByRole('button', { name: /^(Fight|Attack them)$/ }).click();
    await page.getByRole('button', { name: 'Auto-resolve' }).click();
    await page.getByRole('button', { name: 'Back to the dungeon' }).click();
  }
}

/** Walks key by key, fighting whatever turns up on the way. */
async function go(page: Page, moves: string) {
  for (const k of moves) {
    await settle(page);
    await page.keyboard.press(k);
  }
  await settle(page);
}

// Phase 8 exit: a full delve from the entrance to the stairs and back, with fights, a trap, a
// camp, and a rescue.
test('delves to the stairs and back with fights, a trap, a camp, and a rescue', async ({
  page,
}, testInfo) => {
  await startAtBarrow(page);
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  const bar = page.locator('.world-bar');

  // East along the lower corridor, then up the dead end into the dart trap.
  await go(page, 'dwwwaw');
  await go(page, 'w');
  if (!(await readJournal(page)).includes('The dart trap springs!'))
    await page.getByRole('button', { name: 'Step onto the dart trap' }).click();
  expect(await readJournal(page)).toContain('The dart trap springs!');

  // Back down, east, and north through the door to the grave robbers and their captive.
  await go(page, 'ddwwawwwawwwwwwawdww');
  expect(await readJournal(page)).toContain('grave-digger is free');
  await inWindow(page, 'NPCs', (npcs) => expect(npcs).toContainText('grave-digger'));

  // On to the stairs, down, and a camp in the first room below.
  await go(page, 'dwww');
  await page.getByRole('button', { name: 'Take the stairs to The Lower Barrow' }).click();
  await expect(bar).toContainText('The Lower Barrow');
  await go(page, 'w');
  await page.getByRole('button', { name: 'Camp', exact: true }).click();
  await page
    .getByRole('region', { name: 'Camp' })
    .getByRole('button', { name: 'Camp for the quarter' })
    .click();
  expect(await readJournal(page)).toContain('The party camps.');
  await settle(page);
  await page.screenshot({ path: testInfo.outputPath('delve-camp.png'), fullPage: true });

  // Back up and out the way the party came.
  await go(page, 's');
  await page.getByRole('button', { name: 'Take the stairs to The Upper Barrow' }).click();
  await go(page, 'awwwdwwawwwwwdwwwwww');
  await page.getByRole('button', { name: 'Climb out of The Old Barrow' }).click();
  await expect(page.getByRole('group', { name: 'Overland map' })).toBeVisible();
  await inWindow(page, 'NPCs', (npcs) => expect(npcs).toContainText('grave-digger'));
  await page.screenshot({ path: testInfo.outputPath('delve-out.png'), fullPage: true });
});

// Sam's ask: a square of magical darkness looks dark from outside, hiding what lies beyond it.
test('shows a square of magical darkness as black', async ({ page }) => {
  await startAtBarrow(page);
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  await edit(
    page,
    `Object.assign(save.dungeon, { level: 'barrow-lower', at: { x: 6, y: 1 }, facing: 's' });`,
  );
  // 6,4 is dark, three cells down the passage.
  await expect(page.getByRole('img', { name: 'Dungeon view' })).toHaveScreenshot(
    'barrow-darkness.png',
  );
  // Standing in it, the view goes black and the map can't be read (Sam's call).
  await edit(page, `Object.assign(save.dungeon, { at: { x: 6, y: 4 } });`);
  await expect(page.getByRole('img', { name: 'Dungeon view' })).toContainText('Pitch dark');
  await page.getByRole('button', { name: 'Expand dungeon map' }).click();
  await expect(page.getByRole('region', { name: 'Automap' })).toContainText(
    'Too dark to read the map',
  );
});

// Sam's call: a burning brazier lights its square for a party with nothing lit.
test('sees by a brazier with no torch, and only on its square', async ({ page }) => {
  await startAtBarrow(page);
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  const view = page.getByRole('img', { name: 'Dungeon view' });
  await edit(
    page,
    `save.encounter = null;
     Object.assign(save.dungeon, { at: { x: 7, y: 3 }, facing: 'e' });
     Object.assign(save.light, { lit: null, torch: 0, kitTorches: 0 });`,
  );
  await expect(page.locator('.world-bar')).toContainText('No light but the brazier here');
  await expect(view).not.toContainText('Pitch dark');
  await expect(page.getByRole('button', { name: /^Search/ })).toBeEnabled();
});

// Sam's ask: who stands ahead shows in the view: a captive among their guards, and a quest's item.
test('shows a held captive among their guards, and a quest item, in the cells ahead', async ({
  page,
}) => {
  await startAtBarrow(page);
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  const view = page.getByRole('img', { name: 'Dungeon view' });
  await edit(page, `Object.assign(save.dungeon, { at: { x: 9, y: 0 }, facing: 'w' });`);
  await expect(view.locator('.occupant.captive title')).toContainText('held by guards');
  // Seen from down the room, the group is marked on the map too (Sam's ask).
  await page.keyboard.press('a');
  await page.keyboard.press('d');
  await page.getByRole('button', { name: 'Expand dungeon map' }).click();
  // On the minimap and the full map alike.
  await expect(page.locator('.automap .group title')).toContainText([
    'held by guards',
    'held by guards',
  ]);
  await page.getByRole('button', { name: 'Close map' }).click();
  await expect(view).toHaveScreenshot('barrow-captive.png');
  await edit(
    page,
    `save.quests['barrow-torc'] = { status: 'active', step: 2, acceptedDay: 0 };
     Object.assign(save.dungeon, { at: { x: 5, y: 1 }, facing: 'n' });`,
  );
  await expect(view.locator('.occupant.item')).toHaveCount(1);
  // The item lies by a piece of furniture (Sam's ask).
  await expect(view.locator('.furniture.altar').first()).toBeVisible();
  await expect(view).toHaveScreenshot('barrow-quest-item.png');
});

// Sam's ask: a level's boss is seen before the fight. A hoard's guards stand over its chest, named
// for a warlord whose hoard it is, until they're beaten.
test('shows a hoard’s guards, the level’s boss, over its chest in the cells ahead', async ({
  page,
}) => {
  await startAtBarrow(page);
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  const view = page.getByRole('img', { name: 'Dungeon view' });
  await edit(
    page,
    `Object.assign(save.dungeon, {
       dungeon: 'scrap-kings-pumpworks', level: 'scrap-kings-pumpworks-2',
       at: { x: 6, y: 2 }, facing: 'n',
     });`,
  );
  const hoard = view.locator('.occupant.hoard');
  await expect(hoard).toHaveCount(1);
  await expect(hoard.locator('title')).toHaveText('The Scrap King, over a hoard');
  await expect(hoard.locator('svg.foe')).toHaveCount(2);
  await expect(view).toHaveScreenshot('pumpworks-hoard.png');
  await edit(page, `save.beaten.push('scrap-kings-pumpworks/scrap-kings-pumpworks-2/6,0');`);
  await expect(hoard.locator('title')).toHaveText('A hoard');
  await expect(hoard.locator('svg.foe')).toHaveCount(0);
});

test('marks on the automap what the dead have located, until it is taken', async ({
  page,
}, testInfo) => {
  await startAtBarrow(page);
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  await edit(
    page,
    `save.encounter = null;
     Object.assign(save.dungeon, {
       dungeon: 'buried-waterworks', level: 'buried-waterworks-1', at: { x: 4, y: 2 }, facing: 'n',
       located: { 'buried-waterworks-1': { '1,0': 'boss', '9,3': 'hoard' } },
     });`,
  );
  await page.getByRole('button', { name: 'Expand dungeon map' }).click();
  const map = page.getByRole('region', { name: 'Automap' }).locator('svg.automap');
  await expect(map.locator('.located.boss title')).toHaveText("The level's boss");
  await expect(map.locator('.located.hoard title')).toHaveText('A hoard');
  await map.screenshot({ path: testInfo.outputPath('located.png') });
  await page.getByRole('button', { name: /A hoard/ }).press('Enter');
  await expect(map.locator('[data-place="9,3"] .map-selection')).toBeVisible();
  await expect(page.locator('.map-info')).toContainText('Unexplored');
  await expect(page.getByRole('button', { name: 'Walk here' })).toHaveCount(0);
  await edit(page, `save.caches.push('buried-waterworks/buried-waterworks-1/9,3');`);
  await page.getByRole('button', { name: 'Expand dungeon map' }).click();
  await expect(map.locator('.located')).toHaveCount(1);
});

test('marks on the automap and minimap the stairs the dead name, seen or not', async ({ page }) => {
  await startAtBarrow(page);
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  const minimap = page.getByRole('button', { name: 'Expand dungeon map' }).locator('svg.automap');
  await expect(minimap.locator('.mark.down')).toHaveCount(0);
  await edit(
    page,
    `save.encounter = null;
     const grukk = save.members.find((m) => m.character.name === 'Grukk').character;
     grukk.classes = { current: 'full-necromancer', levels: { 'full-necromancer': 3 } };
     grukk.spells = { known: ['query-the-skull'], prepared: ['query-the-skull'] };
     grukk.arts = ['bonetalker'];
     grukk.inventory = grukk.inventory.filter((i) => !/armor|shield/.test(i.id));
     const d = save.dungeon;
     save.corpses = { at: d.dungeon + '/' + d.level + '/' + d.at.x + ',' + d.at.y, hitDice: [1],
       day: save.day, queried: false };`,
  );
  const ask = page.getByRole('dialog', { name: 'The dead' });
  await ask.getByRole('checkbox', { name: 'Where the stairs lie' }).check();
  await ask.getByRole('button', { name: 'Question the dead' }).click();
  await expect(ask).toHaveCount(0);
  expect(await readJournal(page)).toContain('The dead tell of 2 stairs on this level');
  // The stair down at 9,0 is marked though no one has seen it.
  await expect(minimap.locator('.mark.down')).toHaveCount(1);
  await page.getByRole('button', { name: 'Expand dungeon map' }).click();
  const map = page.getByRole('region', { name: 'Automap' }).locator('svg.automap');
  await expect(map.locator('.mark.down')).toHaveCount(1);
  await expect(map.locator('.mark.out')).toHaveCount(1);
  const before = await page.evaluate((key) => localStorage.getItem(key), WORLD_KEY);
  await map.locator('.mark.down').click();
  await expect(page.locator('.map-info')).toContainText('Unexplored');
  await expect(page.getByRole('button', { name: 'Walk here' })).toHaveCount(0);
  await page.keyboard.press('w');
  expect(await page.evaluate((key) => localStorage.getItem(key), WORLD_KEY)).toBe(before);
});

test('walks to a square clicked on the automap, and to the stairs', async ({ page }) => {
  await startAtBarrow(page);
  await page.getByRole('button', { name: 'Enter The Old Barrow' }).click();
  // The whole upper level mapped, as on a return visit.
  await edit(
    page,
    `save.encounter = null;
     save.dungeon.seen['barrow-upper'] = Array.from({ length: 100 }, (_, i) => (i % 10) + ',' + Math.floor(i / 10));`,
  );
  await page.getByRole('button', { name: 'Expand dungeon map' }).click();
  const key = page.getByRole('group', { name: 'Map key' });
  await expect(key).toContainText('Way out to the surface');
  await expect(key).toContainText('Stairs down');
  await expect(key).toContainText('held by guards');
  await expect(key).not.toContainText('Trap');
  await expect(key).not.toContainText('Stairs up');
  const map = page.getByRole('region', { name: 'Automap' }).locator('svg.automap');
  const point = await map.evaluate((svg: SVGSVGElement) => {
    const matrix = svg.getScreenCTM();
    if (!matrix) throw new Error('Dungeon map is offscreen');
    const screen = new DOMPoint(4.5 * 16, 8.5 * 16).matrixTransform(matrix);
    return { x: screen.x, y: screen.y };
  });
  await page.mouse.click(point.x, point.y);
  await expect(page.locator('.world-bar')).toContainText('facing east');
  const at = () =>
    page.evaluate((key) => {
      const s = JSON.parse(localStorage.getItem(key) as string).dungeon;
      return `${s.at.x},${s.at.y}`;
    }, WORLD_KEY);
  await expect.poll(at).toBe('4,8');
  // The nearest stairs from here are the way out.
  await page.getByRole('button', { name: 'Walk to the stairs' }).click();
  await expect.poll(at, { timeout: 15_000 }).toBe('1,8');
  // Lit on the way out, as Chrome's Back to the rig is.
  await expect(page.getByRole('button', { name: 'Climb out of The Old Barrow' })).toHaveClass(
    'create',
  );
});
