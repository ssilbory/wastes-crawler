import { expect, type Page } from '@playwright/test';
import { edit } from './barrow.ts';
import { beginWith, PACKS } from './inventory.ts';
import { HERD } from './mounts.ts';
import { expectNoScroll, expectNoScrollPaged } from './no-scroll.ts';
import { pickRow } from './rows.ts';
import { goTo, townTabs } from './town-tabs.ts';
import { turnToControl } from './windows.ts';

// The fantasy game's town (src/ui/town/), its tabs walked with everything a long campaign puts
// in them.

const LOOT = `save.loot = [4, 6, 8, 10, 12, 20].map((sides) => ({ sides, count: 12 }));`;

/** A pack of 57 lines and more, a porter and a beast, and loot of every size. */
const GOODS = `${PACKS} ${LOOT}
  save.purse = 5000;
  const KIT = ['rope-50', 'crowbar', 'sword-long', 'sword-short', 'halberd', 'spear-heavy',
    'dagger', 'torch', 'lantern', 'bow-large', 'mace', 'axe-war', 'club'];
  put('Gretar', ...Array.from({ length: 45 }, (_, i) => ({ id: KIT[i % KIT.length],
    quantity: 1 + (i % 4),
    ...(i % 13 === 2 ? { quality: 'mastercrafted', bonus: 1 } : {}) })));
  const load = (id, quantity = 1) => ({ id, quantity, location: 'stowed' });
  const taken = save.members.map((x) => x.row + ' ' + x.column);
  const free = [0, 1].flatMap((row) => [0, 1, 2, 3].map((column) => ({ row, column })))
    .filter((at) => !taken.includes(at.row + ' ' + at.column));
  const helper = (n, more) => ({ id: 'npc-' + n, hp: 4, maxHp: 9, ...free[n], quitting: false,
    owed: 0, refund: 0, inventory: [], ...more });
  save.npcs = [
    helper(0, { kind: 'hireling', type: 'porter', name: 'Hroswitha the Unforgiven',
      inventory: [load('torch', 3), load('crowbar')] }),
    helper(1, { kind: 'pack', type: 'pack-bison', name: 'Pack Bison' })];`;

const HIGH_MAGIC = [
  'adopt-the-simulacular-visage',
  'the-jade-palanquin-of-the-faceless-god',
  'open-the-high-road',
  'conjunct-the-vital-viscera',
  'apprehending-the-arcane-form',
];

/** A party with every craft, work begun, a forging gone wrong, and work ordered. */
const CRAFTS = `${LOOT}
  Object.assign(save, { purse: 9000, components: { 'beast-hide': 2, ironwood: 1, 'grave-dust': 3 } });
  for (const x of save.members) {
    Object.assign(x.character.skills,
      { craft: 3, magic: 3, scribing: 3, alchemy: 3, perform: 1, pray: 1, heal: 2 });
    x.character.inventory.push({ id: 'sword-long', quantity: 1, location: 'stowed' },
      { id: 'halberd', quality: 'jury-rigged', quantity: 1, location: 'stowed' });
  }
  const caster = (name, id, spells) => Object.assign(m(name).character, {
    classes: { current: id, levels: { [id]: 9 } },
    spells: { known: spells, prepared: spells.slice(0, 3) } });
  caster('Telwin', 'full-high-mage', ${JSON.stringify(HIGH_MAGIC)});
  caster('Marsan', 'full-necromancer',
    ['query-the-skull', 'raise-corpse', 'boneshaper', 'the-coruscating-coffin']);
  caster('Gretar', 'partial-warrior-skinshifter', []);
  Object.assign(m('Gretar').character, {
    arts: ['change-form', 'savage-talons', 'warform', 'feral-prowess'],
    forms: [{ name: 'Wolf of the Long Winter', humanoid: false, arts: ['savage-talons'] },
      { name: 'Bear', humanoid: false, arts: ['warform'] }] });
  save.projects = save.members.slice(0, 4).map((x, i) => ({ crafter: x.id, kind: 'gear',
    item: 'sword-long', quality: 'normal', daysLeft: 3 + i, town: 'westhold', staying: false,
    ...(i === 1 ? { kind: 'forge', bonus: 1, failed: true, days: 5 } : {}) }));
  const order = { craftsman: 'smith-westhold', weapon: 'sword-long' };
  save.commissions = [{ ...order, bonus: 1, readyDay: 0 },
    { ...order, quality: 'mastercrafted', readyDay: save.day + 9 }];`;

/** Fifteen in the party and at the tavern, some dead or ailing; shares owed; nine new faces. */
const CROWD = `
  m('Gretar').dead = true;
  Object.assign(m('Marsan'), { frail: true, poisoned: true });
  m('Wildera').character.hp.current = 1;
  Object.assign(m('Lashana').character.skills, { perform: 1, pray: 1 });
  save.benched = Array.from({ length: 9 }, (_, i) => {
    const b = structuredClone(m('Talus'));
    b.id = 'b-' + i;
    Object.assign(b.character, { id: 'char-be00000' + i, name: 'Waiting ' + i });
    b.dead = i % 4 === 0;
    return b;
  });
  save.deadShares = [{ name: 'Oda the Guard', owed: 45 }, { name: 'Bo', owed: 12 }];
  save.lost = [{ id: 'char-dead0000', name: 'Ulf' }];
  const roster = JSON.parse(localStorage.getItem('wastes-crawler.roster'));
  for (let i = 0; i < 9; i++) {
    const c = structuredClone(roster.entries[0]);
    c.id = c.character.id = 'char-face000' + i;
    c.character.name = 'Hroswitha the Unforgiven ' + (i + 1);
    roster.entries.push(c);
  }
  localStorage.setItem('wastes-crawler.roster', JSON.stringify(roster));`;

/** Lanternfall held by the warhost, with the Bastion at its walls. */
export const BESIEGED = `
  Object.assign(save, { region: 'dark-lands', elsewhere: { borderlands: save.visited },
    visited: ['6,12', '10,4'], position: { col: 10, row: 4 }, day: 29, purse: 100 });
  const ours = save.factions.settlements;
  ours.assets = ours.assets.filter((a) => a.at !== 'lanternfall');
  ours.bases = ours.bases.filter((b) => b.at !== 'lanternfall');
  save.factions.warhost.bases.push({ at: 'lanternfall', hp: 20, max: 20 });
  save.factions.warhost.assets.push({ uid: 'w9', asset: 'infantry', at: 'lanternfall', hp: 6 });
  save.factions.bastion.assets.push({ uid: 'b9', asset: 'infantry', at: 'lanternfall', hp: 6 });
  save.sieges = [{ town: 'lanternfall', attacker: 'bastion', defender: 'warhost', began: 28,
    next: 35, camps: [], joined: false, pass: false, stock: 0, gate: null }];`;

const visit = (page: Page, town = 'Rubblegate') =>
  page.getByRole('button', { name: `Visit ${town}`, exact: true }).click();
const opened = (page: Page) => page.locator('.town-tab:visible');
const press = (page: Page, name: string | RegExp) =>
  opened(page).getByRole('button', { name }).first().click();
const choose = (page: Page, what: string, label: string) =>
  opened(page).getByRole('combobox', { name: what, exact: true }).selectOption({ label });

/**
 * One of a tab's own tabs on all its pages; or a list on all of its, then its first row and the
 * others named on all of theirs.
 */
async function walkTab(page: Page, tab: string, own?: string, ...rows: (string | RegExp)[]) {
  await goTo(page, tab, own);
  const where = own ? `${tab}, ${own}` : tab;
  const list = opened(page).locator('.list-detail:visible');
  if (!(await list.count())) return expectNoScrollPaged(page, where, opened(page));
  const pager = list.locator('.pager');
  if (await pager.count()) await expectNoScrollPaged(page, where, pager);
  else await expectNoScroll(page, where);
  for (const row of [/./, ...rows]) {
    const detail = await pickRow(page, row, opened(page));
    await expectNoScrollPaged(page, `${where}: ${String(row)}`, detail);
  }
}

/** The town itself and its shop, with a sale that asks first and an answer under it. */
export async function walkTrade(page: Page) {
  await beginWith(page, GOODS);
  await visit(page);
  await expectNoScrollPaged(page, 'town, on coming in', opened(page));
  await walkTab(page, 'Shop', 'Buy', /^Torch/);
  await choose(page, 'Show', 'Armor');
  await walkTab(page, 'Shop', 'Buy');
  await press(page, 'Buy');
  await expectNoScroll(page, 'Shop: a purchase made');
  await goTo(page, 'Shop', 'Pack');
  await choose(page, 'Whose', 'Gretar');
  await walkTab(page, 'Shop', 'Pack', /\(readied\)/);
  await press(page, /^Sell/);
  await expect(opened(page).getByRole('button', { name: 'Sell for good' })).toBeVisible();
  await expectNoScroll(page, 'Shop: a sale of gear in use');
  await walkTab(page, 'Shop', 'Sell loot');
  await walkTab(page, 'Shop', 'Loads', /^Pack Bison/);
}

/** Each keeper called on this month, with a full stock, and everyone's orders under way. */
const STOCKED = `
  const MAGIC = ['sword-long', 'sword-great', 'bow-large', 'halberd', 'mace', 'sword-long'];
  save.craftsmen = { 'smith-westhold': { since: save.day, pool: 900,
    stock: MAGIC.map((weapon, i) => ({ weapon, bonus: 1 + (i % 3) })),
    goods: MAGIC.map((item, i) => (i % 2 ? { item, mod: 'razor-edge' } : { item, quality: 'mastercrafted' })),
    parts: { 'beast-hide': 3, ironwood: 1 } } };
  const DRAUGHTS = ['healing-draught', 'greater-healing', 'restorative-tonic', 'antidote'];
  save.alchemists = { 'alchemist-westhold': { since: save.day,
    stock: Object.fromEntries(DRAUGHTS.map((id) => [id, 3])) } };
  save.brewOrders = [{ alchemist: 'alchemist-westhold', item: 'greater-healing', doses: 3, readyDay: 0 }];`;

/** The craftsman, alchemist and wizard, each before the call and after it. */
export async function walkKeepers(page: Page) {
  await beginWith(
    page,
    `${CRAFTS}
     save.majorProjects['inst-sanctum-westhold'] = { renown: 0, bought: 0, done: 0, daysLeft: null,
       help: [], trouble: null, shutUntil: null, specialist: 'Ama Quill' };`,
  );
  await visit(page);
  for (const keeper of ['Craftsman', 'Alchemist', 'Wizard']) await walkTab(page, keeper);
  await edit(page, STOCKED);
  await visit(page);
  for (const [keeper, tabs] of [
    ['Craftsman', ['Magic', 'Plain', 'Commission', 'Components', 'Sell loot', 'Ordered']],
    ['Alchemist', ['For sale', 'To order', 'About', 'Ordered']],
    ['Wizard', ['To order', 'About']],
  ] as const) {
    if (keeper === 'Wizard') {
      await goTo(page, keeper);
      await press(page, /^Call on /);
    }
    for (const own of tabs) await walkTab(page, keeper, own);
  }
}

/** The workshop with four at work, and the stable with a herd. */
export async function walkWork(page: Page) {
  await beginWith(page, `${CRAFTS} ${HERD}`);
  await visit(page);
  for (const own of ['Under way', 'Make', 'Brew', 'Scribe', 'Enchant', 'Forge', 'Mods', 'Upkeep'])
    await walkTab(page, 'Workshop', own);
  await walkTab(page, 'Stable', 'Buy', /^Riding Goat/);
  await walkTab(page, 'Stable', "The party's");
}

/** Training, for a skinshifter and for a mage with spells to prepare, and a class switch. */
export async function walkTraining(page: Page) {
  await beginWith(page, `${CRAFTS} m('Gretar').character.xp = 99; m('Telwin').character.xp = 99;`);
  await visit(page);
  await goTo(page, 'Training');
  for (const [who, tabs] of [
    ['Gretar', ['Level', 'Forms', 'Class']],
    ['Telwin', ['Level', 'Spells']],
  ] as const) {
    await choose(page, 'Who', who);
    for (const own of tabs) await walkTab(page, 'Training', own);
    if (who !== 'Gretar') continue;
    await goTo(page, 'Training', 'Class');
    await press(page, /^Switch/);
    await expectNoScrollPaged(page, 'Training, Class: the question', opened(page));
  }
}

/** The tavern, the inn and healer, the quests, the coaches and the arena, for a crowd. */
export async function walkPeople(page: Page) {
  await beginWith(page, CROWD);
  await visit(page);
  await walkTab(page, 'Tavern', 'Party', /^Waiting 4/);
  for (const own of ['New faces', 'Lost', 'Hirelings', 'Rumors'])
    await walkTab(page, 'Tavern', own);
  await walkTab(page, 'Inn and healer', 'Inn');
  await walkTab(page, 'Inn and healer', 'Healer', /^Marsan/);
  await walkTab(page, 'Inn and healer', 'Crypt');
  await walkTab(page, 'Quests', undefined, /^The Raider Camp/);
  await press(page, /^Take on/);
  await expectNoScroll(page, 'Quests: one taken on');
  await walkTab(page, 'Coaches');
  await walkTab(page, 'Arena');
}

/** A town held against the party with a siege on, then the tavern of a party all lost. */
export async function walkTroubles(page: Page) {
  await beginWith(page, BESIEGED);
  await visit(page, 'Lanternfall');
  await expectNoScrollPaged(page, 'a held town, on coming in', opened(page));
  await walkTab(page, 'Siege');
  const out = opened(page).getByRole('button', { name: 'Keep out of it' });
  await turnToControl(opened(page), out);
  await out.click();
  await expectNoScroll(page, 'a siege kept out of');
  await edit(
    page,
    `save.sieges = []; save.members = []; save.lost = [{ id: 'char-dead0000', name: 'Ulf' }];`,
  );
  await expect(townTabs(page)).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'The party is lost.' })).toBeVisible();
  for (const own of ['New faces', 'Lost', 'Hirelings', 'Rumors'])
    await walkTab(page, 'Tavern', own);
}

const KNOWN = [
  ...HIGH_MAGIC.filter((id) => id !== 'the-jade-palanquin-of-the-faceless-god'),
  'calculation-of-the-evoked-servitor',
  'casting-forth-the-inner-eye',
  'cognitive-supersession-of-the-inferior-orders',
  'conjunction-of-the-inexorable-step',
  'the-coruscating-coffin',
  'damnation-of-the-sense',
  'decree-of-ligneous-dissolution',
  'decree-of-lithic-dissolution',
  'the-excellent-transpicuous-transformation',
  'exhalation-of-congelating-cold',
  'extirpate-arcana',
  'foresightful-apprehension',
  'the-glass-chimes-of-the-bamboo-terrace',
  'the-howl-of-light',
];

/** Each step of a level for a mage with eighteen spells, then its summary. */
export async function walkLevelUp(page: Page) {
  await beginWith(
    page,
    `Object.assign(m('Telwin').character, { xp: 39,
       classes: { current: 'full-high-mage', levels: { 'full-high-mage': 6 } },
       spells: { known: ${JSON.stringify(KNOWN)}, prepared: ${JSON.stringify(KNOWN.slice(0, 4))} } });`,
  );
  await visit(page);
  await goTo(page, 'Training', 'Level');
  await choose(page, 'Who', 'Telwin');
  await press(page, /^Level up/);
  const dialog = page.getByRole('dialog', { name: 'Level up Telwin' });
  const step = async (name: string) => {
    await expect(dialog.getByRole('region', { name })).toBeVisible();
    await expectNoScrollPaged(page, `level up: ${name}`, dialog);
  };
  const onward = (to: string) => dialog.getByRole('button', { name: `On to ${to}` }).click();
  await step('Foci');
  await dialog.getByRole('combobox', { name: 'Focus (any)' }).selectOption({ label: 'Die Hard' });
  await expectNoScroll(page, 'level up: a focus picked');
  await onward('spells and abilities');
  await step('Spells and abilities');
  // As many of each as its heading asks for.
  for (const group of await dialog.locator('fieldset').all()) {
    const asked = (await group.locator('legend').innerText()).match(/\d+/)?.[0];
    for (let i = 0; i < Number(asked); i += 1) await group.getByRole('checkbox').nth(i).check();
  }
  await expect(dialog.getByRole('list', { name: 'Still needed' })).toHaveCount(0);
  await onward('skills');
  await step('Skills');
  await dialog.getByRole('button', { name: 'Raise Lead' }).click();
  await expectNoScroll(page, 'level up: a skill planned');
  await onward('preparing spells');
  await step('Prepare spells');
  await dialog.getByRole('button', { name: 'Level up', exact: true }).click();
  await step('Level up summary');
  await expect(dialog.getByRole('button', { name: 'Done' })).toBeVisible();
}
