import { expect, type Page } from '@playwright/test';
import { beginWith, PACKS } from './inventory.ts';
import { expectNoScrollPaged } from './no-scroll.ts';
import { pickRow, walkList } from './rows.ts';
import { closeWindow, openWindow, windowNames } from './windows.ts';

// The overland's windows from the ☰ menu (ScreenWindows.tsx), each full.

/** Cinderhold, in the Dark Lands: factions, sieges, Workings, projects, and places to found. */
const CINDERHOLD = `
  Object.assign(save, { region: 'dark-lands', elsewhere: { borderlands: save.visited },
    visited: ['6,12'], position: { col: 6, row: 12 }, purse: 9000, renown: 40,
    countersigns: ['ruinfield-gate', 'ash-road-patrol', 'ashgate-hold', 'bunker-watch', 'throne-road'] });`;

const QUESTS = `
  for (const id of ['bandit-camp', 'surveyor', 'letters', 'watchtower', 'barrow-torc', 'corpse-road',
    'barrow-bones', 'pilgrimage-highcairn', 'corpse-thieves', 'pit-bones', 'mourners-road'])
    save.quests[id] = { status: 'active', step: 0, acceptedDay: save.day };`;

const NPC = (n: number, more: string) => `{ id: 'npc-${n}', kind: 'hireling', type: 'guard',
  name: 'Hroswitha the Unforgiven', hp: 2, maxHp: 9, row: 0, column: 3, quitting: false, owed: 0,
  refund: 0, inventory: [], ${more} }`;

/** Three projects with help, building work, and an end; six Workings begun; two NPCs. */
const WORKS = `
  const work = (more) => ({ renown: 0, bought: 0, done: null, daysLeft: null, help: [],
    trouble: null, shutUntil: null, specialist: null, ...more });
  save.majorProjects = {
    'secure-ash-road': work({ renown: 5, help: [{ faction: 'settlements', points: 12 }] }),
    'wall-lanternfall': work({ renown: 8, done: 1, trouble: 'bastion', shutUntil: save.day + 9 }),
    'found-crypt-cinderhold': work({}),
  };
  save.workings = Array.from({ length: 6 }, (_, i) => ({ working: 'watch-lamps',
    town: 'cinderhold', lead: m('Telwin').id, daysLeft: 9 + i, away: i === 1 ? 31 : 0,
    done: i > 3 ? 3 : null }));
  save.npcs = [${NPC(0, '')}, ${NPC(1, `column: 2, row: 1, type: 'mundane-physician', name: 'Bo'`)}];`;

const HIGH_MAGIC = [
  'adopt-the-simulacular-visage',
  'the-jade-palanquin-of-the-faceless-god',
  'open-the-high-road',
  'conjunct-the-vital-viscera',
  'apprehending-the-arcane-form',
];
const NECROMANCY = ['raise-corpse', 'query-the-skull', 'boneshaper'];
const ELEMENTS = ['pact-of-stone-and-sea', 'rouse-the-sapling', 'call-the-elder-tree'];

/** Each of the party's powers over the road, with the hurt, the sick, and the dead to use them on. */
const POWERS = `
  const caster = (name, id, level, spells) => Object.assign(m(name).character, {
    classes: { current: id, levels: { [id]: level } }, spells: { known: spells, prepared: spells } });
  caster('Telwin', 'full-high-mage', 10, ${JSON.stringify(HIGH_MAGIC)});
  caster('Marsan', 'full-necromancer', 9, ${JSON.stringify(NECROMANCY)});
  m('Marsan').character.arts = ['bonetalker'];
  caster('Talus', 'full-elementalist', 9, ${JSON.stringify(ELEMENTS)});
  caster('Lashana', 'healer-partial-mage', 9, []);
  m('Lashana').character.arts = ['healing-touch', 'revive-the-fallen', 'purge-ailment'];
  caster('Gretar', 'partial-warrior-skinshifter', 9, []);
  m('Gretar').character.arts = ['change-form', 'savage-talons', 'warform', 'feral-prowess'];
  m('Gretar').character.forms = [
    { name: 'Wolf of the Long Winter', humanoid: false, arts: ['feral-prowess'], feral: 'dex' },
    { name: 'War Shape', humanoid: true, arts: ['warform'] },
    { name: 'Owl', humanoid: false, arts: ['savage-talons'] }];
  m('Wildera').character.arts = ['bind-companion', 'mind-call'];
  for (const x of save.members.slice(0, 3)) {
    x.character.hp.current = 2;
    x.poisoned = true;
    x.disease = { id: 'grave-rot', nights: 2, saves: 0 };
  }
  save.members[3].frail = true;
  save.towns.eastmarch = save.towns.grimcairn = { spent: 0, looted: 0, since: 0 };
  save.corpses = { at: save.region + '/' + save.position.col + ',' + save.position.row,
    hitDice: [1, 1, 2, 3], day: save.day, queried: false };
  put('Gretar', { id: 'antidote', quantity: 2 });
  for (const id of ['healing-draught', 'greater-healing', 'restorative-tonic', 'waking-tonic',
    'tabula-rasa'])
    put('Lashana', { id, quantity: 2 });`;

/** Cinderhold's party with every list full. */
export const openLists = (page: Page) => beginWith(page, `${CINDERHOLD} ${QUESTS} ${WORKS}`);

/** A window with a list, at its first row and at the one with the most to show. */
async function walkListWindow(page: Page, name: string, row: RegExp) {
  const panel = await openWindow(page, name);
  await walkList(page, panel, name);
  const detail = await pickRow(page, row, panel);
  await expectNoScrollPaged(page, `${name}, ${String(row)}`, detail);
  await closeWindow(page);
}

/** The quests and the projects, and a project just founded. */
export async function walkTasks(page: Page): Promise<void> {
  await openLists(page);
  await walkListWindow(page, 'Quests', /^Letters/);
  await walkListWindow(page, 'Projects', /^Secure the Ash Road/);
  const projects = await openWindow(page, 'Projects');
  const found = await pickRow(page, /^Found an arena/, projects);
  await found.getByRole('button', { name: 'Found an arena' }).click();
  await expect(found).toContainText('Needs an arena master');
  await expectNoScrollPaged(page, 'Projects: one just founded', found);
  await closeWindow(page);
}

/** The other two lists, and the windows of one text. */
export async function walkNews(page: Page): Promise<void> {
  await openLists(page);
  await walkListWindow(page, 'Workings', /^Heatless/);
  await walkListWindow(page, 'Factions', /^Grisk/);
  for (const name of ['NPCs', 'Orders and sieges', 'Save']) {
    await openWindow(page, name);
    await expectNoScrollPaged(page, name, page.getByRole('dialog', { name }));
    await closeWindow(page);
  }
}

/** The windows of the party's powers, and the rest that hold one text or a form, a few to a walk. */
const POWER_WINDOWS = {
  magic: ['Necromancy', 'Greenwood', 'Conjunct the Vital Viscera', 'High Road', 'High Magic'],
  gifts: ['Companions', 'Forms', 'Pact of Stone and Sea', 'Scrolls'],
  doses: ['Antidotes', 'Potions'],
  cures: ['Revive the Fallen', 'Purge Ailment', 'Hardcore', 'Save'],
};

/** Every window of the powers is in the menu, and each of this walk's fits. */
export const walkPowers = (which: keyof typeof POWER_WINDOWS) => async (page: Page) => {
  // Out of their armor, which bars casting.
  await beginWith(
    page,
    `for (const x of save.members) x.character.inventory = []; ${PACKS} ${POWERS}`,
  );
  const dead = page.getByRole('dialog', { name: 'The dead' });
  await dead.getByRole('button', { name: 'Not now' }).click();
  const elsewhere = ['Characters', 'Formation', 'Inventory', 'Mounts', 'Projects', 'Workings'];
  const others = [...elsewhere, 'Return to Overland start', 'Full screen'];
  const names = (await windowNames(page)).filter((n) => !others.includes(n));
  // One that a later power adds must join a walk.
  expect(names.sort()).toEqual([...Object.values(POWER_WINDOWS).flat(), 'NPCs'].sort());
  for (const name of POWER_WINDOWS[which]) {
    await openWindow(page, name);
    await expectNoScrollPaged(page, name, page.getByRole('dialog', { name }));
    if (name === 'Potions') await expectFocusBack(page);
    await closeWindow(page);
  }
};

/** From the last page of the potions, a popup closes back to the button that opened it, in view. */
async function expectFocusBack(page: Page) {
  const doses = page.getByRole('group', { name: 'Tabula Rasa' });
  const opener = doses.getByRole('button').last();
  await expect(opener).toBeInViewport({ ratio: 1 });
  await opener.click();
  const popup = page.getByRole('dialog', { name: /^Tabula Rasa/ });
  await expect(popup).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(popup).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(opener).toBeInViewport({ ratio: 1 });
}
