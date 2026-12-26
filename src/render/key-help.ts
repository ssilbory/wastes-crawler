// The keys each screen answers to, for the list `?` shows (Sam's ask). Pure.
import type { KeyAction, Settings } from '../data/schemas/index.ts';
import { ORDER_KEYS } from './cwn-commands.ts';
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

/** A fight's command keys (CommandMenu.tsx). */
export const FIGHT_KEYS: readonly KeyRow[] = [
  { keys: '1 to 9', does: 'Pick a command or preview a target' },
  { keys: 'Enter', does: 'Confirm the previewed target' },
  { keys: 'Backspace', does: 'Back out of a command' },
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
 * What a key does in a Chrome fight (BattleView.tsx): next of the crew, next weapon, an order, or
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

/** A Chrome fight's keys (BattleView.tsx, through chromeFightKey). */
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
