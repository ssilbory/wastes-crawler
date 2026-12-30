import { expect, type Locator, type Page } from '@playwright/test';
import { ARMORY, JIN, MAXINE, seedRoster } from './chrome-fighters.ts';

const WORLD = 'wastes-crawler.chrome.world';

/** Changes the saved campaign in place: `code` is the body of a function of the world, `w`. */
export async function editWorld(page: Page, code: string, more: unknown = null): Promise<void> {
  await page.evaluate(
    ([key, body, extra]) => {
      const w = JSON.parse(localStorage.getItem(key) as string);
      new Function('w', 'more', body)(w, extra);
      localStorage.setItem(key, JSON.stringify(w));
    },
    [WORLD, code, more] as const,
  );
  await page.reload();
}

const NAMES = [
  ...['Rook', 'Mara Vale', 'Ives Calder', 'Nell Soto', 'Dace Montgomery', 'Wilhelmina Strand'],
  ...['Tomas Oyelaran', 'Priya Ramanathan', 'Kestrel', 'Bo', 'Anneliese Marchetti', 'Old Yusuf'],
];

/** At Last Stop, which sells everything: a full crew, hurt and leveling, with over 80 items. Jin's
 *  pack is long, and the fifth of the crew, Mara, is a summoner with twelve spirits. */
const HEAVY = `
  const base = w.crew[0];
  const [maxine, armory, names, count] = more;
  const make = (over) => ({ ...structuredClone(base), ...over, version: base.version });
  const plain = { skillPoints: 2, pendingFoci: 1, deck: null, programs: [], loaded: [], cyber: [], edges: ['hard-to-kill', 'on-target'], skills: { shoot: 1 } };
  w.crew = [make(maxine), base, make(armory), ...names.map((name, i) => make({ ...plain, id: 'op-' + i, name }))].slice(0, count);
  w.crew[1].cyber = [
    { id: 'cranial-jack', complication: null, mods: [{ id: 'low-maintenance', days: 3, seq: 1 }] },
    { id: 'dermal-armor-ii', complication: null }, { id: 'cybereyes', complication: null },
  ];
  w.crew[2].skills = { ...w.crew[2].skills, heal: 1, fix: 2 };
  w.crew[2].foci = [{ id: 'healer', level: 1 }, { id: 'ace-driver', level: 2 }];
  w.crew[2].inventory.push({ kind: 'gear', id: 'kit-medkit', quantity: 2 },
    { kind: 'weapon', id: 'combat-rifle', quantity: 1, serial: 'combat-rifle-1', mods: [{ id: 'customized', days: 9, seq: 2 }] });
  w.crew[1].inventory.push(...w.crew[2].inventory.filter((i) => i.kind === 'weapon').slice(0, 14).map((i) => ({ kind: 'weapon', id: i.id, quantity: 1 })));
  w.crew[3].hp = 3;
  Object.assign(w.crew[4], {
    magic: true, edges: ['summoner', 'on-target'], skills: { summon: 3 },
    designs: Array.from({ length: 12 }, (_, i) => ({
      id: 'spirit-' + i, name: 'Streets after midnight ' + (i + 1), form: 'spirit-form-iii',
      powers: ['misty-form', 'mislead', 'ghostly-presence'].slice(0, 1 + (i % 3)),
    })),
  });
  w.frail = [{ id: w.crew[3].id, tried: false }, { id: w.crew[4].id, tried: true }];
  w.infected = [w.crew[5].id];
  w.strain = { [w.crew[0].id]: 2, [w.crew[5].id]: 4 };
  w.magic = true;
  w.day = 197;
  w.map = 'deep-wastes';
  w.position = { col: 16, row: 12 };
  w.enlisted = w.crew.map((o) => o.id);
  w.passengers = [
    { id: 'p1', kind: 'captive', source: 'water-hauler', name: 'Captured water hauler', npc: 'unaffiliated-street-thug', hp: 2 },
    ...[['elite-bodyguard', 'response-team-commander-or-swat-captain', 500, 'Wilhelmina Castellanos-Stroud'],
      ['corp-guard', 'basic-corp-guard-or-city-cop', 100, 'Dez Okafor'],
      ['street-muscle', 'low-end-private-security-and-street-muscle', 50, 'Bo Tran']].map(([type, npc, wage, name], i) => (
      { id: 'guard-' + (i + 1), kind: 'guard', type, name, npc, hp: 2 + i, wage, strain: 3 * i, post: i === 1 ? 'rig' : 'party' })),
  ];
  Object.assign(w.stash, {
    bullets: 12480, scrap: 3120, components: 14, supplies: 2500, remoteLinks: 2,
    paydata: ['transit-hub', 'the-silo', 'saint-agnes'].map((site, i) => ({ site, value: 5000 * (i + 1) })),
    implants: [{ id: 'cranial-jack' }, { id: 'aesthetic-augmentation-suite' }],
    magic: ['rifle-plus-2', 'wand-heal-injury', 'greater-mending-draught', 'ward-physical-1'].map((item, i) => ({
      uid: 'magic-' + (i + 1), item, identified: i !== 3, linked: i === 0 ? w.crew[0].id : null, charges: i === 1 ? 5 : null,
    })),
    grimoires: [{ uid: 'grimoire-1', spell: 'blast', studied: {} }],
  });
  w.rig.mods = ['augmented-armor', 'reinforced-chassis', 'supplementary-tanks'];
  w.rig.backlog = { 'reinforced-chassis': 4 };
  for (const [i, id] of ['transit-records', 'job-razor', 'heap-regulator', 'cargo-suburbs', 'job-dogfather', 'saint-agnes-clear', 'job-halvorsen', 'cargo-deep', 'job-rattlesnake', 'silo-logs'].entries())
    w.quests[id] = i < 7 ? { status: 'done', step: 1, acceptedDay: 1 } : { status: 'active', step: 0, acceptedDay: 190 };
  w.ladder.beaten = ['razor', 'dogfather', 'halvorsen'];
  for (const [i, id] of ['gang-member', 'veteran-gang-gunman', 'veteran-gang-bruiser', 'vicious-guard-dog', 'rage-zombie', 'unaffiliated-street-thug', 'petty-mage', 'master-wizard', 'legendary-hired-killer', 'basic-corp-guard-or-city-cop', 'veteran-corp-guard-city-cop-or-swat-team', 'gang-lieutenant-or-minor-boss'].entries())
    w.foes['npc:' + id] = { met: 20 + i, beaten: i % 4 };
  w.log = Array.from({ length: 200 }, (_, i) =>
    'Day ' + (i + 1) + '. Wilhelmina Strand trades the last of the jerrycans to a convoy on the salt road for 40 bullets.');
`;

/** The campaign at its longest, on the map at a town that has every service. */
export async function openHeavyCampaign(page: Page, crew: 6 | 16): Promise<void> {
  await seedRoster(page, [JIN]);
  await page.goto('/#/chrome/wastes/seed/crawl-1');
  await page.getByRole('checkbox', { name: 'Jin Park' }).check();
  await page.getByRole('button', { name: 'Roll out' }).click();
  await expect(page.getByRole('region', { name: 'Status' })).toBeVisible();
  await editWorld(page, HEAVY, [MAXINE, ARMORY, [...NAMES, 'Quill'], crew]);
}

/** Goes to the map, the crew page, or a town, by its button in the bar or else the ☰ menu. */
export async function toScreen(page: Page, name: RegExp): Promise<void> {
  const tab = page.getByRole('navigation', { name: 'Screens' }).getByRole('button', { name });
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  await expect(tab.or(menu).first()).toBeVisible();
  if (await tab.isVisible()) return tab.click();
  await menu.click();
  await page.getByRole('navigation', { name: 'Windows' }).getByRole('button', { name }).click();
}

/** Opens a tab of the page, or of `head`, whether they show as a row or as a select. */
export async function openTab(
  page: Page,
  name: string,
  head: Locator = page.locator('.wastes-page-head'),
): Promise<void> {
  await expect(head.locator('.tabs-copy button').first()).toBeAttached();
  const select = head.locator('.tabs-fit > select');
  if (!(await select.count())) {
    await head.getByRole('tab', { name: new RegExp(`^${name}`) }).click();
    return;
  }
  const value = await select.evaluate(
    (el: HTMLSelectElement, start) =>
      [...el.options].find((o) => o.text.startsWith(start))?.value ?? '',
    name,
  );
  await select.selectOption(value);
}

/** Opens a view of the Garage tab: its mods, its fittings and guns, or the kept vehicles. */
export const garageView = (page: Page, name: 'Mods' | 'Fittings' | 'Vehicles'): Promise<void> =>
  openTab(page, name, page.locator('.wastes-panel-head'));

/** Opens an operator's sheet from the map's, the crawl's, or a page's crew, at one of its tabs. */
export async function openSheet(page: Page, who: string, tab?: string): Promise<Locator> {
  await page.getByRole('button', { name: `Open ${who}'s character sheet` }).click();
  const sheet = page.getByRole('dialog', { name: 'Characters' });
  if (tab) await openTab(page, tab, sheet);
  return sheet;
}

/** Picks a row of the list showing, turning pages to reach it, and gives its detail. */
export async function pickRow(
  page: Page,
  name: string | RegExp,
  within: Page | Locator = page,
): Promise<Locator> {
  const list = within.locator('.list-detail:visible');
  await expect(list).toBeVisible();
  const back = within.getByRole('button', { name: 'Back to the list' });
  if (await back.isVisible()) await back.click();
  const row = list.getByRole('option', { name });
  const next = list.locator('.pager').getByRole('button', { name: 'Next' });
  const prev = list.locator('.pager').getByRole('button', { name: 'Prev' });
  for (const way of [next, prev])
    while (!(await row.count()) && (await way.getAttribute('aria-disabled')) === 'false')
      await way.click();
  await row.first().click();
  return within.locator('.list-detail-pane:visible');
}
