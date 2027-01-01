import { expect, type Locator, type Page } from '@playwright/test';
import { edit } from './barrow.ts';
import { beginWith } from './inventory.ts';
import { expectNoScroll, expectNoScrollPaged } from './no-scroll.ts';

// The fantasy popups that wait for an answer (PagedCard.tsx), each full, over the map and in the
// dungeon (LockPopOut.tsx, CampPanel.tsx), then the dungeon and the map with every action offered.

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true });

/** The popup by this name on all its pages, with its answers in view on each. */
async function walkPopup(page: Page, name: string | RegExp, where = String(name)) {
  const popup = page.getByRole('dialog', { name });
  await expect(popup).toBeVisible();
  await expectNoScrollPaged(page, where, popup);
  return popup;
}

/** Eight in the party, two of them casters whose spells help in a dungeon or before a fight. */
export const EIGHT = `
  for (const i of [0, 1]) {
    const twin = structuredClone(save.members[i]);
    twin.id = 'extra-' + i;
    twin.character.id = 'char-0000001' + i;
    twin.character.name = ['Hroswitha the Unforgiven', 'Bo'][i];
    save.members.push(twin);
  }
  save.members.forEach((x, i) => Object.assign(x, { row: Math.floor(i / 4), column: i % 4 }));
  const caster = (name, id, level, spells) => {
    Object.assign(m(name).character, { classes: { current: id, levels: { [id]: level } },
      spells: { known: spells, prepared: spells }, inventory: [] });
  };
  caster('Telwin', 'full-high-mage', 10, ['the-excellent-transpicuous-transformation',
    'the-inexorable-imputation', 'phantasmal-mimesis', 'the-ochre-sigil-of-juxtaposition']);
  caster('Talus', 'full-elementalist', 9, ['the-burrower-below', 'tremors-of-the-depths']);`;

const meet = (more: string) => `
  save.bestiary = ['thug-or-militia', 'veteran-soldier', 'beastman-trooper'];
  save.encounter = { enemies: [['thug-or-militia', 'thug-or-militia', 'veteran-soldier'],
      ['beastman-trooper', 'beastman-trooper'], ['veteran-soldier']],
    nature: 'hostile', reaction: 'expected', parleyed: false, captive: 'merchant', offer: null,
    quest: null, hostile: true, spotted: false,
    text: 'The party meets 3 Thug or Militia, 2 Beastman Trooper and a Veteran Soldier. A bound merchant sits among them.',
    ...${more} };`;

const NPCS = `
  const npc = (n, name) => ({ id: 'npc-' + n, kind: 'hireling', type: 'guard', name, hp: 9,
    maxHp: 9, row: n, column: 0, quitting: false, owed: 0, refund: 0, inventory: [] });
  save.npcs = [npc(0, 'Aldo'), npc(1, 'Wilhelmina of the Low Marsh')];`;

/** Foes met on the road, who is met after a fight, and what the party finds too heavy. */
export async function walkMeetings(page: Page): Promise<void> {
  await beginWith(page, `${EIGHT} ${meet('{}')}`);
  await walkPopup(page, 'Encounter');
  await button(page, 'Journal').click();
  await expectNoScroll(page, 'the journal over an encounter');
  await page.keyboard.press('Escape');
  await edit(
    page,
    `save.members.splice(6);` +
      meet(`{ enemies: [['aurochs']], hostile: false, reaction: 'helpful', beast: 'aurochs',
      nature: 'wary', parleyed: true, captive: null }`),
  );
  await walkPopup(page, 'Encounter', 'a beast that offers to follow');

  await edit(
    page,
    `save.encounter = null; ${NPCS}
     save.surrendered = { at: save.region + '/' + save.position.col + ',' + save.position.row,
       monsters: ['thug-or-militia', 'veteran-soldier', 'beastman-trooper', 'petty-mage',
         'human-raider', 'thug-or-militia', 'thug-or-militia'],
       questioned: false, recruited: false };`,
  );
  const yielded = await walkPopup(page, 'The surrendered');
  await yielded.getByRole('button', { name: 'Let them go' }).click();
  await edit(page, `save.freedCaptive = 'merchant';`);
  const freed = await walkPopup(page, 'A freed captive');
  await freed.getByRole('button', { name: 'Let them go their own way' }).click();
}

/** What is asked before the party moves on, its plans, and the coach. */
export async function walkPlans(page: Page): Promise<void> {
  await beginWith(
    page,
    `${EIGHT} save.members.splice(7);
     const spells = ['query-the-skull', 'raise-corpse'];
     Object.assign(m('Telwin').character, { spells: { known: spells, prepared: spells },
       classes: { current: 'full-necromancer', levels: { 'full-necromancer': 9 } } });
     Object.assign(m('Lashana').character, { arts: ['healing-touch', 'revive-the-fallen'],
       classes: { current: 'healer-partial-mage', levels: { 'healer-partial-mage': 8 } } });
     const at = save.region + '/' + save.position.col + ',' + save.position.row;
     const slain = save.members.filter((x) => x.id.startsWith('extra'));
     for (const x of slain) { x.dead = true; x.character.hp.current = 0; }
     save.fallen = { at, members: slain.map((x) => x.id) };
     save.corpses = { at, hitDice: [1, 1, 2, 3], day: save.day, queried: false };
     save.laden = { dice: [20, 20, 10, 6, 6], components: ['beast-hide'], owe: 200, shared: [] };
     save.loot = [{ count: 400, sides: 20 }, { count: 4, sides: 10 }, { count: 3, sides: 6 }];
     save.components = { 'beast-hide': 60, ironwood: 40 };
     save.purse = 90000;`,
  );
  const answer = async (name: string, how: string) => {
    const popup = await walkPopup(page, name);
    await popup.getByRole('button', { name: how }).click();
  };
  await answer('Revive the Fallen', 'Not now');
  const dead = page.getByRole('dialog', { name: 'The dead' });
  for (const kind of ['Raise the dead', 'Question the dead']) {
    await dead.getByRole('radio', { name: kind }).click();
    await walkPopup(page, 'The dead', `the dead: ${kind}`);
  }
  await dead.getByRole('button', { name: 'Not now' }).click();
  await answer('Too laden', 'Leave the smallest new ones');
  await edit(
    page,
    'save.corpses = save.fallen = save.laden = null; save.destination = { col: 5, row: 10 };',
  );
  for (const name of [/^Plan$/, /^Travel on$/, /^Journal$/])
    await expect(button(page, name)).toBeVisible();
  await expectNoScroll(page, 'the map, bound for a hex');
  await button(page, 'Plan').click();
  const plan = await walkPopup(page, 'Quarter plan', 'the plan to hike');
  await plan.getByRole('radio', { name: 'Camp' }).click();
  await walkPopup(page, 'Quarter plan', 'the plan to camp');
  await edit(
    page,
    `save.destination = null; save.position = { col: 16, row: 8 };
     save.coach = { route: 'west-road', to: 'eastmarch', checkedDay: 0,
       path: [17, 18, 19, 20].map((col) => ({ col, row: 8 })) };`,
  );
  await expectNoScroll(page, 'the map, aboard a coach');
  await button(page, 'Coach').click();
  await walkPopup(page, 'Coach');
}

const CHEST = `
  const d = save.dungeon;
  save.chests.push({ at: d.dungeon + '/' + d.level + '/' + d.at.x + ',' + d.at.y, difficulty: 100,
    trap: { name: 'spring blade', save: 'evasion',
      effect: { kind: 'damage', dice: { count: 1, sides: 2, modifier: 0 } } },
    trapState: 'noticed', looked: true, heavy: false, vault: false, spoils: null, cache: null,
    loot: null, animated: null });`;

/** The dungeon: its exit, a trap with every other action, its map, and its popups. */
export async function walkDungeon(page: Page): Promise<void> {
  await beginWith(page, `${EIGHT} save.position = { col: 5, row: 10 };`);
  await expectNoScroll(page, 'the map, over a way down');
  await button(page, /^Enter The Old Barrow/).click();
  await expectNoScroll(page, 'a dungeon, at its exit');
  await edit(
    page,
    `const d = save.dungeon;
     Object.assign(d, { at: { x: 4, y: 7 }, facing: 'n' });
     d.seen[d.level] = Array.from({ length: 100 }, (_, i) => (i % 10) + ',' + Math.floor(i / 10));
     d.traps[d.level] = { '4,6': 'noticed' };
     d.sensed[d.level] = ['4,6', '8,1', '1,7'];`,
  );
  await expect(button(page, /^Disarm/)).toBeVisible();
  await expectNoScroll(page, 'a dungeon, before a trap');
  const actions = button(page, 'Actions');
  if (await actions.count()) {
    await actions.click();
    await walkPopup(page, 'Actions');
    await page.keyboard.press('Escape');
  }
  await walkMapPlaces(page);
  await edit(page, `Object.assign(save.dungeon, { level: 'barrow-lower', at: { x: 1, y: 1 } });`);
  const camp = button(page, 'Camp');
  if (!(await camp.isVisible())) await actions.click();
  await camp.click();
  await walkPopup(page, 'Camp');
  await edit(page, CHEST);
  await walkPopup(page, 'A locked chest');
  await edit(page, `save.chests = []; ${meet('{ captive: null }')}`);
  await walkPopup(page, 'Encounter', 'an encounter in a dungeon');
}

/** The dungeon's map, its key, and what it says of the place with the most marks. */
async function walkMapPlaces(page: Page) {
  await button(page, 'Expand dungeon map').click();
  const map: Locator = page.getByRole('dialog', { name: 'Dungeon map' });
  await expectNoScroll(page, 'the dungeon map');
  const key = map.getByRole('group', { name: 'Map key' });
  const toggle = map.getByRole('button', { name: 'Key', exact: true });
  if (await toggle.count()) await toggle.click();
  await expectNoScrollPaged(page, 'the map key', key);
  await key.getByRole('button').filter({ hasText: 'Altar' }).last().focus();
  await page.keyboard.press('Enter');
  await expectNoScrollPaged(page, 'a place on the map', map.locator('.map-place'));
  await page.keyboard.press('Escape');
}
