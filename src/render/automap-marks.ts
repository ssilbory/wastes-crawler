// What the dungeon automap marks on the squares the party has seen (Sam's calls, 2026-12-09): the
// way out to the surface and the stairs up and down, known armed traps, locked doors not yet
// opened (docs/rules-adaptation.md, Locks and chests), and chests not yet opened, with a key that
// names only the kinds drawn; and the stairs Query the Skull has named, seen or not. Read-only.
import type { GameData } from '../game/character/context.ts';
import { lockedAt } from '../game/dungeon/doors.ts';
import type { World } from '../game/world/types.ts';
import type { Cell } from '../rules/grid.ts';
import type { Occupant } from './dungeon-occupants.ts';
import {
  drawnKinds,
  gatherMarks,
  lockMarks,
  OUT_GLYPH,
  SHARED_KEY,
  type KeyEntry,
  type LockMark,
  type SquareMark,
} from './map-key.ts';

export type AutomapMarkKind = 'out' | 'up' | 'down' | 'trap' | 'chest';
export type AutomapKeyKind = AutomapMarkKind | 'lock';

/** Each kind's glyph and name, in the order the map key lists them. */
export const AUTOMAP_KEY: Record<AutomapKeyKind, KeyEntry> = {
  out: { glyph: OUT_GLYPH, title: 'Way out to the surface' },
  up: SHARED_KEY.up,
  down: SHARED_KEY.down,
  trap: SHARED_KEY.trap,
  lock: SHARED_KEY.lock,
  chest: { glyph: '▭', title: 'Unopened chest' },
};
const ORDER = Object.keys(AUTOMAP_KEY) as AutomapKeyKind[];

/** A seen square as the automap draws it: stairs and known armed traps by their kind. */
interface SeenCell extends Cell {
  key: string;
  kind: string;
}

const MARKED = new Set<string>(['out', 'up', 'down', 'trap']);

/**
 * The glyphs on the seen squares: stairs and known traps from the cells, and the chests standing
 * with no one over them (dungeon-occupants.ts) where Query the Skull hasn't marked the square; and
 * the stairs it has named on squares not yet seen.
 */
export function automapMarks(
  cells: readonly SeenCell[],
  occupants: ReadonlyMap<string, Occupant>,
  located: ReadonlySet<string>,
  stairs: readonly SeenCell[] = [],
): SquareMark<AutomapMarkKind>[] {
  const seen = new Set(cells.map((c) => c.key));
  const found: (Cell & { kind: AutomapMarkKind })[] = [
    ...cells,
    ...stairs.filter((c) => !seen.has(c.key)),
  ]
    .filter((c) => MARKED.has(c.kind))
    .map((c) => ({ x: c.x, y: c.y, kind: c.kind as AutomapMarkKind }));
  for (const [key, o] of occupants) {
    if (!o.chest || o.figures.length > 0 || !seen.has(key) || located.has(key)) continue;
    const [x, y] = key.split(',').map(Number) as [number, number];
    found.push({ x, y, kind: 'chest' });
  }
  return gatherMarks(found, ORDER as AutomapMarkKind[]);
}

/** The locked doors on the edges of seen squares, each once, until opened (doors.ts). */
export const automapLocks = (w: World, data: GameData, cells: readonly Cell[]): LockMark[] =>
  lockMarks(cells, (c, side) => lockedAt(w, data, c, side));

/** The kinds drawn on this level's automap, in key order. */
export const automapKey = (
  marks: readonly SquareMark<AutomapMarkKind>[],
  locks: readonly LockMark[],
): AutomapKeyKind[] =>
  drawnKinds(ORDER, [
    ...marks.map((m) => m.kinds[0] as AutomapMarkKind),
    ...(locks.length ? (['lock'] as const) : []),
  ]);
