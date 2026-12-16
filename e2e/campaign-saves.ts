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

/** At Last Stop, which sells everything: a full crew, hurt and leveling, with over 80 items. */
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
  w.crew[3].hp = 3;
  w.frail = [{ id: w.crew[3].id, tried: false }, { id: w.crew[4].id, tried: true }];
  w.infected = [w.crew[5].id];
  w.strain = { [w.crew[0].id]: 2, [w.crew[5].id]: 4 };
  w.magic = true;
  w.map = 'deep-wastes';
  w.position = { col: 16, row: 12 };
  w.enlisted = w.crew.map((o) => o.id);
  w.passengers = [
    { id: 'p1', kind: 'captive', source: 'water-hauler', name: 'Captured water hauler', npc: 'unaffiliated-street-thug', hp: 2 },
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

/** Opens one of a page's tabs, whether they show as a row or as a select. */
export async function openTab(page: Page, name: string): Promise<void> {
  const head = page.locator('.wastes-page-head');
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

/** Picks a row of the list showing, turning pages to reach it, and gives its detail. */
export async function pickRow(page: Page, name: string | RegExp): Promise<Locator> {
  await expect(page.locator('.list-detail:visible')).toBeVisible();
  const back = page.getByRole('button', { name: 'Back to the list' });
  if (await back.isVisible()) await back.click();
  const row = page.locator('.list-detail:visible').getByRole('option', { name });
  const next = page.locator('.list-detail:visible .pager').getByRole('button', { name: 'Next' });
  const prev = page.locator('.list-detail:visible .pager').getByRole('button', { name: 'Prev' });
  for (const way of [next, prev])
    while (!(await row.count()) && (await way.getAttribute('aria-disabled')) === 'false')
      await way.click();
  await row.first().click();
  return page.locator('.list-detail-pane:visible');
}
