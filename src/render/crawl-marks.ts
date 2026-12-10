// What the full Chrome crawl map marks on the squares the crew has seen: stairs, places to jack in
// (Sam's calls, docs/rules-adaptation.md: Networks, Remote links, Left behind), devices, loot not
// yet taken, spotted traps, and locked doors.
import { featureKey, lockKey, stairsAt, type Here } from '../game/cwn/crawl/levels.ts';
import { cellKey, FACINGS, type Cell } from '../rules/grid.ts';

export type StairKind = 'out' | 'up' | 'down';
export type MarkKind =
  'hacker' | 'link' | 'terminal' | 'sentry' | 'camera' | 'safe' | 'cache' | 'trap';
export type KeyKind = StairKind | MarkKind | 'lock';

/** Each kind's glyph and name, in the order the map key lists them. */
export const MAP_KEY: Record<KeyKind, { glyph: string; title: string }> = {
  out: { glyph: '⇧', title: 'Way out to the rig' },
  up: { glyph: '↑', title: 'Stairs up' },
  down: { glyph: '↓', title: 'Stairs down' },
  hacker: { glyph: '@', title: 'Hacker left jacked in' },
  link: { glyph: '◎', title: 'Remote link' },
  terminal: { glyph: '▣', title: 'Terminal' },
  sentry: { glyph: '⊕', title: 'Sentry gun' },
  camera: { glyph: '◉', title: 'Camera' },
  safe: { glyph: '▦', title: 'Safe' },
  cache: { glyph: '□', title: 'Cache of salvage' },
  trap: { glyph: '✕', title: 'Trap' },
  lock: { glyph: '▮', title: 'Locked door' },
};
const ORDER = Object.keys(MAP_KEY) as KeyKind[];

/** A seen square's marks, the first of them drawn and all of them named. */
export interface SquareMark extends Cell {
  kinds: MarkKind[];
}
/** A locked door, on the east or south side of its square. */
export interface LockMark extends Cell {
  side: 'e' | 's';
}

export const seenSquares = (h: Here): Cell[] =>
  (h.crawl.seen[h.crawl.level] ?? []).map((key) => {
    const [x, y] = key.split(',').map(Number) as [number, number];
    return { x, y };
  });

/** The stairs on the seen squares. */
export const seenStairs = (h: Here): (Cell & { kind: StairKind })[] =>
  seenSquares(h).flatMap((s) => {
    const kind = stairsAt(h, s);
    return kind ? [{ ...s, kind }] : [];
  });

/** What lies on each seen square: unfinished features, and the crew's jack-in points. */
export function squareMarks(h: Here): SquareMark[] {
  const { level, hacker, link } = h.crawl;
  const seen = new Set(h.crawl.seen[level] ?? []);
  const found: (Cell & { kind: MarkKind })[] = [];
  if (hacker?.level === level) found.push({ ...hacker.at, kind: 'hacker' });
  if (link?.level === level) found.push({ ...link.at, kind: 'link' });
  for (const f of h.level.features) {
    const key = featureKey(level, f);
    if (h.state.done.includes(key)) continue;
    if (f.kind === 'trap' && !h.state.spotted.includes(key)) continue;
    if (f.kind === 'foes' || f.kind === 'boss') continue;
    found.push({ ...f.at, kind: f.kind });
  }
  const bySquare = new Map<string, SquareMark>();
  for (const m of found.filter((m) => seen.has(cellKey(m)))) {
    const mark = bySquare.get(cellKey(m)) ?? { x: m.x, y: m.y, kinds: [] };
    mark.kinds.push(m.kind);
    bySquare.set(cellKey(m), mark);
  }
  return [...bySquare.values()].map((m) => ({
    ...m,
    kinds: m.kinds.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)),
  }));
}

/** The locked doors on the edges of seen squares, each once. */
export function lockMarks(h: Here): LockMark[] {
  const { level } = h.crawl;
  const out = new Map<string, LockMark>();
  for (const c of seenSquares(h)) {
    for (const side of FACINGS) {
      const key = lockKey(level, c, side);
      if (!h.map.locked(c, side) || h.state.unlocked.includes(key)) continue;
      // lockKey names the door from the square to its west or north.
      const at = side === 'w' ? { x: c.x - 1, y: c.y } : side === 'n' ? { x: c.x, y: c.y - 1 } : c;
      out.set(key, { ...at, side: side === 'w' || side === 'e' ? 'e' : 's' });
    }
  }
  return [...out.values()];
}

/** The kinds drawn on this level's map, in key order, so the key gives nothing unseen away. */
export function mapKeyKinds(h: Here): KeyKind[] {
  const drawn = new Set<KeyKind>([
    ...seenStairs(h).map((s) => s.kind),
    ...squareMarks(h).map((m) => m.kinds[0] as MarkKind),
    ...(lockMarks(h).length ? (['lock'] as const) : []),
  ]);
  return ORDER.filter((k) => drawn.has(k));
}
