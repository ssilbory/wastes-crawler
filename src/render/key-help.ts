// The keys each screen answers to, for the list `?` shows (Sam's ask). Pure.
import type { KeyAction, Settings } from '../data/schemas/index.ts';
import { ORDER_KEYS } from './cwn-commands.ts';
import { FOOT_KEYS } from './foot/foot-orders.ts';
import { ACTION_NAMES, keyLabel } from './settings-view.ts';

export interface KeyRow {
  keys: string;
  does: string;
}

const HELP: KeyRow = { keys: '?', does: 'Show these keys' };

/** The hex map's keys (MapScreen.tsx and map-keys.ts). */
export const MAP_KEYS: readonly KeyRow[] = [
  { keys: 'G', does: 'Travel on toward the targeted hex' },
  { keys: 'H', does: 'Plan a hike' },
  { keys: 'C', does: 'Plan a camp' },
  { keys: 'Q', does: 'Play out the quarter as planned' },
  { keys: 'T', does: 'Visit the town here' },
  {
    keys: 'Space',
    does: 'Play out the quarter toward the targeted hex; with none, visit the town or go down the way here',
  },
  { keys: 'Arrow keys', does: 'Move between hexes on the map, once it has focus' },
  { keys: 'Enter', does: 'Target the hex in focus' },
  HELP,
];

const ALL_ACTIONS = Object.keys(ACTION_NAMES) as KeyAction[];

/** Rows for the move keys, as the settings bind them. */
const boundRows = (settings: Pick<Settings, 'keys'>, actions: readonly KeyAction[]): KeyRow[] =>
  actions.map((a) => ({
    keys: settings.keys[a].map(keyLabel).join(' or ') || 'Not set',
    does: ACTION_NAMES[a],
  }));

/** The dungeon's keys, as the settings bind them (DungeonScreen.tsx). */
export function dungeonKeys(settings: Pick<Settings, 'keys'>): KeyRow[] {
  return [
    ...boundRows(settings, ALL_ACTIONS),
    { keys: 'Click the map', does: 'Walk to a square already seen; any key stops the walk' },
    HELP,
  ];
}

/** A fantasy fight's keys (OrdersPanel.tsx). */
export const FIGHT_KEYS: readonly KeyRow[] = [
  { keys: '1 to 9', does: 'Give a numbered order, or preview a target' },
  { keys: 'Up or Down', does: 'Change weapon' },
  { keys: 'Left or Right', does: 'Change the tab of orders' },
  { keys: 'Page Up or Page Down', does: 'Turn the page of orders or targets' },
  { keys: 'Enter', does: 'Confirm the previewed target' },
  { keys: 'Backspace', does: 'Back out of an order' },
  { keys: 'D', does: 'Take the default action' },
  HELP,
];

/** The Chrome wastes map's keys (WastesMapScreen.tsx, through HexMap and map-keys.ts). */
export const CHROME_MAP_KEYS: readonly KeyRow[] = [
  { keys: 'Arrow keys', does: 'Move between hexes on the map, once it has focus' },
  { keys: 'Enter or Space', does: 'Target the hex in focus' },
  HELP,
];

/** The move keys a Chrome crawl answers to (CrawlScreen.tsx): all but Search. */
const CRAWL_ACTIONS: readonly KeyAction[] = ALL_ACTIONS.filter((a) => a !== 'search');

/** A Chrome crawl's keys, as the settings bind them (CrawlScreen.tsx). */
export function crawlKeys(settings: Pick<Settings, 'keys'>): KeyRow[] {
  return [
    ...boundRows(settings, CRAWL_ACTIONS),
    { keys: 'Click the full map', does: 'Walk to a square already seen; any key stops the walk' },
    HELP,
  ];
}

/**
 * What a key does in a Chrome fight with vehicles (RoadFight.tsx): next of the crew, next weapon, an order, or
 * Done or Wait.
 */
export function chromeFightKey(
  key: string,
): { flip: -1 | 1 } | { weapon: -1 | 1 } | { order: number } | { turn: 'done' | 'wait' } | null {
  if (key === 'ArrowLeft' || key === 'ArrowRight') return { flip: key === 'ArrowLeft' ? -1 : 1 };
  if (key === 'ArrowUp' || key === 'ArrowDown') return { weapon: key === 'ArrowUp' ? -1 : 1 };
  if (key.toLowerCase() === 'd') return { turn: 'done' };
  if (key.toLowerCase() === 'w') return { turn: 'wait' };
  const order = ORDER_KEYS.indexOf(key);
  return order >= 0 ? { order } : null;
}

/**
 * What a key does in a Chrome fight on foot (FootFight.tsx): as chromeFightKey, but each order has
 * a key of its own (foot-orders.ts), and T and M take the next target and open More.
 */
export function footFightKey(
  key: string,
):
  | { flip: -1 | 1 }
  | { weapon: -1 | 1 }
  | { turn: 'done' | 'wait' }
  | { order: string }
  | { target: 1 }
  | { more: true }
  | null {
  const low = key.toLowerCase();
  if (low === 't') return { target: 1 };
  if (low === 'm') return { more: true };
  if (Object.values<string>(FOOT_KEYS).includes(low)) return { order: low };
  const does = chromeFightKey(key);
  return does && !('order' in does) ? does : null;
}

/** The keys of a Chrome fight on foot (FootFight.tsx, through footFightKey). */
export const FOOT_FIGHT_KEYS: readonly KeyRow[] = [
  { keys: '1', does: 'Shoot, or strike with a melee weapon in hand' },
  { keys: '2', does: 'Burst' },
  { keys: '3', does: 'Rush, or strike with your best melee weapon' },
  { keys: '4', does: 'Send a drone or a hijacked machine' },
  { keys: '5 and 6', does: 'Move in, and move back' },
  { keys: '7 and 8', does: 'Take the best cover in reach, or the spot picked, and total defense' },
  { keys: '9', does: 'Withdraw from melee' },
  { keys: '0', does: 'First aid' },
  { keys: 'R', does: 'Reload the gun in hand' },
  { keys: 'G and A', does: 'Gang up on the target, and make the gang’s attack' },
  { keys: 'K', does: 'Mark the target for the next friend to shoot it' },
  {
    keys: 'H',
    does: 'Hold an attack: for when the target acts, or from your own orders, for any foe who comes closer',
  },
  { keys: 'P', does: 'Pin the target down with a gun that fires bursts' },
  {
    keys: 'F',
    does: 'Covering fire over the target’s range, with a gun for it braced behind cover',
  },
  { keys: 'S', does: 'Shield the friend picked, or whoever needs it most' },
  { keys: 'T', does: 'Pick the next target' },
  { keys: 'M', does: 'More orders: team moves, covering fire, drones, hacking, magic, and gear' },
  { keys: 'Up and Down arrows', does: 'Pick the previous or next weapon' },
  { keys: 'Left and Right arrows', does: 'Flip to the previous or next of the crew' },
  { keys: 'D', does: 'Done: finish with this operator and go to the next' },
  { keys: 'W', does: 'Wait: stop the turn from ending by itself' },
  HELP,
];

/** A Chrome fight's keys with vehicles (RoadFight.tsx, through chromeFightKey). */
export const CHROME_FIGHT_KEYS: readonly KeyRow[] = [
  {
    keys: [`${ORDER_KEYS[0]} to ${ORDER_KEYS[8]}`, ...ORDER_KEYS.slice(9)].join(', '),
    does: 'Give that numbered order: the picked weapon first, then moves and defense',
  },
  { keys: 'Up and Down arrows', does: 'Pick the previous or next weapon' },
  { keys: 'Left and Right arrows', does: 'Flip to the previous or next of the crew' },
  { keys: 'D', does: 'Done: finish with this operator and go to the next' },
  { keys: 'W', does: 'Wait: stop the turn from ending by itself' },
  HELP,
];
