import type { Page } from '@playwright/test';

// Operators as heavy as a Chrome fight gets: every tab of orders, many weapons, drones, and a deck.
const line = (kind: string, id: string, quantity = 1) => ({ kind, id, quantity });
const drone = (model: string, hp: number, weapons: string[] = []) => ({
  model,
  fittings: [],
  weapons,
  hp,
  focusGear: false,
});

export const PLAIN = {
  version: 10,
  goal: 'Get a car',
  level: 3,
  xp: 0,
  scores: { str: 14, dex: 12, con: 11, int: 10, wis: 9, cha: 7 },
  modifierBonuses: {},
  underdog: false,
  magic: false,
  spells: [] as string[],
  prepared: [] as string[],
  designs: [] as unknown[],
  arts: [] as string[],
  artSkill: null,
  darkArts: [],
  background: 'soldier',
  skills: { shoot: 0, exert: 0, notice: 1, stab: 0, drive: 0 } as Record<string, number>,
  edges: ['hard-to-kill', 'on-target'],
  prodigy: null,
  foci: [{ id: 'alert', level: 1 }],
  cyber: [] as unknown[],
  syndromes: [],
  alienation: 0,
  maxHp: 40,
  hp: 40,
  worn: 'street-leathers',
  inventory: [
    line('armor', 'street-leathers'),
    line('weapon', 'knife', 2),
    line('weapon', 'rifle'),
  ],
  cash: 210,
  drones: [] as unknown[],
  deck: null as string | null,
  programs: [] as unknown[],
  loaded: [] as string[],
  onStick: [],
  skillPoints: 0,
  skillCredit: {},
  boosts: 0,
  pendingFoci: 0,
  pendingEdges: 0,
  vehicles: [],
};

const ARMS = [
  ...['light-pistol', 'heavy-pistol', 'advanced-bow', 'rifle', 'combat-rifle', 'submachine-gun'],
  ...['shotgun', 'combat-shotgun', 'sniper-rifle', 'taser-pistol', 'automatic-rifle', 'knife'],
  ...['club', 'spear', 'sword', 'big-sword', 'advanced-knife', 'advanced-sword'],
];
const HACKS = ['glitch', 'deactivate', 'sabotage', 'hijack', 'drone', 'machine'];
const PREPARED = [
  ...['blast', 'stun', 'bless', 'compulsion', 'emotion', 'haste', 'triage', 'curse'],
];
const DECK = {
  cyber: [{ id: 'cranial-jack', complication: null }],
  deck: 'taifu',
  programs: HACKS.map((id) => ({
    id,
    kind: ['drone', 'machine'].includes(id) ? 'subject' : 'verb',
    from: 'bought',
  })),
  loaded: HACKS,
};

/** Every kind of order at once: guns and blades, two drones, hacking, spells, spirits, and arts. */
export const MAXINE = {
  ...PLAIN,
  ...DECK,
  id: 'maxine',
  name: 'Maxine Vandergelt',
  level: 10,
  magic: true,
  scores: { str: 14, dex: 16, con: 18, int: 16, wis: 14, cha: 12 },
  spells: PREPARED,
  prepared: PREPARED,
  designs: [
    { id: 'wolf', name: 'Wolf', form: 'physical-form-i', powers: ['violent-will'] },
    { id: 'night', name: 'Night', form: 'spirit-form-ii', powers: ['misty-form', 'mislead'] },
  ],
  arts: ['blades-of-will', 'alacrity-sublime', 'martial-instinct', 'spiritbane'],
  skills: { shoot: 4, exert: 2, stab: 3, drive: 3, punch: 2, program: 4, cast: 3, summon: 3 },
  edges: ['spellcaster', 'summoner', 'graced'],
  foci: [
    { id: 'alert', level: 2 },
    { id: 'drone-pilot', level: 2 },
  ],
  maxHp: 90,
  hp: 90,
  inventory: [
    line('armor', 'street-leathers'),
    ...['knife', 'sword', 'heavy-pistol', 'combat-rifle', 'submachine-gun', 'sniper-rifle'].map(
      (id) => line('weapon', id),
    ),
    line('gear', 'ammunition-per-round', 200),
    line('gear', 'kit-medkit'),
    line('deck', 'taifu'),
  ],
  drones: [drone('pitbull', 15, ['combat-rifle']), drone('roach', 8)],
};

/** A sword with both of the mods that give orders (CWN 3.4.5). */
export const HOT_SWORD = {
  ...line('weapon', 'sword'),
  serial: 'hot-1',
  mods: [{ id: 'shock-burst' }, { id: 'thermal-charge' }],
};

/** One with a gun rack: nineteen weapons and their fists. */
export const ARMORY = {
  ...PLAIN,
  id: 'armory',
  name: 'Armory',
  inventory: [
    line('armor', 'street-leathers'),
    ...ARMS.map((id) => line('weapon', id)),
    // Its On Turn orders make it the weapon with the most.
    HOT_SWORD,
  ],
};

/** A hacker and no mage, whose only orders are on the Combat tab. */
export const JIN = {
  ...PLAIN,
  ...DECK,
  id: 'jin',
  name: 'Jin Park',
  level: 5,
  edges: ['hacker', 'hard-to-kill'],
  skills: { program: 3, shoot: 1, fix: 1, drive: 1 },
  inventory: [...PLAIN.inventory, line('deck', 'taifu')],
};

const NAMES = [
  ...['Rook', 'Mara Vale', 'Ives Calder', 'Nell Soto', 'Dace Montgomery', 'Wilhelmina Strand'],
  ...['Tomas Oyelaran', 'Priya Ramanathan', 'Kestrel'],
];

/** A crew of twelve. */
export const TWELVE = [
  MAXINE,
  JIN,
  ARMORY,
  ...NAMES.map((name, i) => ({ ...PLAIN, id: `op-${i + 1}`, name })),
];

export const seedRoster = (page: Page, operators: readonly unknown[]) =>
  page.addInitScript(
    (text) => localStorage.setItem('wastes-crawler.chrome.operators', text),
    JSON.stringify({ kind: 'chrome-wastes-roster', operators }),
  );
