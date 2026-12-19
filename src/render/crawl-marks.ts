// What the full Chrome crawl map marks on the squares the crew has seen: stairs, places to jack in
// (Sam's calls, docs/rules-adaptation.md: Networks, Remote links, Left behind), devices, loot not
// yet taken, spotted traps, and locked doors.
import { levelReach } from '../data/level-reach.ts';
import { featureKey, lockKey, stairsAt, type Here } from '../game/cwn/crawl/levels.ts';
import { vehicleParked } from '../game/cwn/crawl/raid.ts';
import { cellKey, type Cell } from '../rules/grid.ts';
import {
  drawnKinds,
  gatherMarks,
  lockMarks as locksOn,
  OUT_GLYPH,
  SHARED_KEY,
  type KeyEntry,
  type LockMark,
  type SquareMark,
} from './map-key.ts';
import { mapLegend, type MapLegend } from './map-legend.ts';

export type { LockMark };
export type StairKind = 'out' | 'up' | 'down';
export type MarkKind =
  'hacker' | 'link' | 'terminal' | 'sentry' | 'camera' | 'safe' | 'cache' | 'vehicle' | 'trap';
export type KeyKind = StairKind | MarkKind | 'lock';

/** Each kind's glyph and name, in the order the map key lists them. */
export const MAP_KEY: Record<KeyKind, KeyEntry> = {
  out: { glyph: OUT_GLYPH, title: 'Way out to the rig' },
  up: SHARED_KEY.up,
  down: SHARED_KEY.down,
  hacker: { glyph: '@', title: 'Hacker left jacked in' },
  link: { glyph: '◎', title: 'Remote link' },
  terminal: { glyph: '▣', title: 'Terminal' },
  sentry: { glyph: '⊕', title: 'Sentry gun' },
  camera: { glyph: '◉', title: 'Camera' },
  safe: { glyph: '▦', title: 'Safe' },
  cache: { glyph: '□', title: 'Cache of salvage' },
  vehicle: { glyph: '◘', title: 'Vehicle' },
  trap: SHARED_KEY.trap,
  lock: SHARED_KEY.lock,
};
const ORDER = Object.keys(MAP_KEY) as KeyKind[];

/** The squares the crew has seen, less any solid rock a save has down as seen. */
export const seenSquares = (h: Here): Cell[] => {
  const reach = levelReach(h.map, [h.crawl.at]);
  return (h.crawl.seen[h.crawl.level] ?? [])
    .filter((key) => reach.has(key))
    .map((key) => {
      const [x, y] = key.split(',').map(Number) as [number, number];
      return { x, y };
    });
};

/** The stairs on the seen squares. */
export const seenStairs = (h: Here): (Cell & { kind: StairKind })[] =>
  seenSquares(h).flatMap((s) => {
    const kind = stairsAt(h, s);
    return kind ? [{ ...s, kind }] : [];
  });

/** What lies on each seen square: unfinished features, and the crew's jack-in points. */
export function squareMarks(h: Here): SquareMark<MarkKind>[] {
  const { level, hacker, link } = h.crawl;
  const seen = new Set(seenSquares(h).map(cellKey));
  const found: (Cell & { kind: MarkKind })[] = [];
  if (hacker?.level === level) found.push({ ...hacker.at, kind: 'hacker' });
  if (link?.level === level) found.push({ ...link.at, kind: 'link' });
  for (const f of h.level.features) {
    const key = featureKey(level, f);
    if (h.state.done.includes(key)) continue;
    if (f.kind === 'trap' && !h.state.spotted.includes(key)) continue;
    if (f.kind === 'foes' || f.kind === 'boss') continue;
    if (f.kind === 'vehicle' && !vehicleParked(h.crawl)) continue;
    found.push({ ...f.at, kind: f.kind });
  }
  return gatherMarks(
    found.filter((m) => seen.has(cellKey(m))),
    ORDER as MarkKind[],
  );
}

const MINIMAP_KINDS = new Set<MarkKind>([
  'hacker',
  'link',
  'terminal',
  'safe',
  'cache',
  'vehicle',
  'trap',
]);

/** The marks the minimap draws: the crew's own and the finds, no sentries or cameras. */
export const minimapMarks = (marks: SquareMark<MarkKind>[]): SquareMark<MarkKind>[] =>
  marks.flatMap((m) => {
    const kinds = m.kinds.filter((k) => MINIMAP_KINDS.has(k));
    return kinds.length ? [{ ...m, kinds }] : [];
  });

/** The locked doors on the edges of seen squares, each once, until unlocked. */
export const lockMarks = (h: Here): LockMark[] =>
  locksOn(
    seenSquares(h),
    (c, side) =>
      h.map.locked(c, side) && !h.state.unlocked.includes(lockKey(h.crawl.level, c, side)),
  );

/** The kinds drawn on this level's map, in key order, so the key gives nothing unseen away. */
export const mapKeyKinds = (h: Here): KeyKind[] =>
  drawnKinds(ORDER, [
    ...seenStairs(h).map((s) => s.kind),
    ...squareMarks(h).map((m) => m.kinds[0] as MarkKind),
    ...(lockMarks(h).length ? (['lock'] as const) : []),
  ]);

/** A crawl square is shown as 3 meters across (Sam's call, 2026-12-09). */
export const SQUARE_METERS = 3;

/** The crawl map's legend, labelled in meters. */
export const crawlLegend = (h: Here, size: number): MapLegend =>
  mapLegend({ width: h.map.width * size, height: h.map.height * size }, size, {
    per: SQUARE_METERS,
    name: 'meters',
  });
