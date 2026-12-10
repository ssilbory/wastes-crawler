// The glyphs both games' level maps draw on seen squares, and the key that names only the kinds
// drawn, so it gives nothing unseen away. Read-only.
import { cellKey, FACINGS, type Cell, type Facing } from '../rules/grid.ts';

export interface KeyEntry {
  glyph: string;
  title: string;
}

/** The marks both maps share; each game names its own way out. */
export const SHARED_KEY = {
  up: { glyph: '↑', title: 'Stairs up' },
  down: { glyph: '↓', title: 'Stairs down' },
  trap: { glyph: '✕', title: 'Trap' },
  lock: { glyph: '▮', title: 'Locked door' },
} as const satisfies Record<string, KeyEntry>;

/** The glyph for the way out of a site or dungeon. */
export const OUT_GLYPH = '⇧';

/** A seen square's marks, in key order: the first is drawn, and all are named. */
export interface SquareMark<K extends string> extends Cell {
  kinds: K[];
}

/** A locked door, on the east or south side of its square. */
export interface LockMark extends Cell {
  side: 'e' | 's';
}

/** What lies on each square, gathered by square, each square's kinds in key order. */
export function gatherMarks<K extends string>(
  found: readonly (Cell & { kind: K })[],
  order: readonly K[],
): SquareMark<K>[] {
  const bySquare = new Map<string, SquareMark<K>>();
  for (const m of found) {
    const mark = bySquare.get(cellKey(m)) ?? { x: m.x, y: m.y, kinds: [] };
    mark.kinds.push(m.kind);
    bySquare.set(cellKey(m), mark);
  }
  return [...bySquare.values()].map((m) => ({
    ...m,
    kinds: m.kinds.sort((a, b) => order.indexOf(a) - order.indexOf(b)),
  }));
}

/** The locked doors on the edges of the squares, each once, named by its west or north square. */
export function lockMarks(
  squares: readonly Cell[],
  locked: (c: Cell, side: Facing) => boolean,
): LockMark[] {
  const out = new Map<string, LockMark>();
  for (const c of squares)
    for (const side of FACINGS) {
      if (!locked(c, side)) continue;
      const mark: LockMark = {
        x: side === 'w' ? c.x - 1 : c.x,
        y: side === 'n' ? c.y - 1 : c.y,
        side: side === 'w' || side === 'e' ? 'e' : 's',
      };
      out.set(`${cellKey(mark)},${mark.side}`, mark);
    }
  return [...out.values()];
}

/** The kinds drawn, in key order. */
export const drawnKinds = <K extends string>(order: readonly K[], drawn: Iterable<K>): K[] => {
  const set = new Set(drawn);
  return order.filter((k) => set.has(k));
};

/** The key as a line of text: each glyph and its name. */
export const keyText = <K extends string>(kinds: readonly K[], key: Record<K, KeyEntry>): string =>
  kinds.map((k) => `${key[k].glyph} ${key[k].title.toLowerCase()}`).join(' · ');
