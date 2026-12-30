// Generated crawl sites (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Crawl sites), on
// the fantasy ruins' maze pieces (src/game/dungeon/maze.ts; docs/decisions/0004-procedural-levels.md):
// a seeded maze per level opened into rooms, stairs at the far ends, and the profile's foes, caches,
// safes, traps, sentries, cameras, and locked doors on its squares.
import type {
  CrawlFeature,
  CrawlLevel,
  CrawlLine,
  CrawlProfile,
  CrawlSite,
} from '../../../data/schemas/cwn/index.ts';
import type { Facing } from '../../../data/schemas/index.ts';
import { weightedPick } from '../../../rules/cwn/wastes.ts';
import { createRng, type Rng } from '../../../rules/rng.ts';
import {
  cellOf,
  decorate,
  distances,
  framed,
  maze,
  pair,
  render,
  takeCell,
  type Cell,
  type Edges,
} from '../../dungeon/maze.ts';

const pick = <T>(rng: Rng, xs: readonly T[]): T => xs[rng.int(0, xs.length - 1)] as T;

/** Turns some framed passages into locked doors, never on the way up's own square. */
function lockDoors(
  rng: Rng,
  edges: Edges,
  p: CrawlProfile,
  up: Cell,
): { at: Cell; side: Facing; difficulty: number }[] {
  const candidates = [...edges.entries()]
    .filter(([key, g]) => g !== 's' && !key.split('|').includes(`${up.x},${up.y}`))
    .map(([key]) => key.split('|').map(cellOf) as [Cell, Cell])
    .filter(([a, b]) => framed(edges, p.width, p.height, a, b));
  const locks: { at: Cell; side: Facing; difficulty: number }[] = [];
  for (let i = 0; i < p.locks && candidates.length > 0; i++) {
    const [a, b] = candidates.splice(rng.int(0, candidates.length - 1), 1)[0] as [Cell, Cell];
    (edges as Map<string, string>).set(pair(a, b), 'l');
    locks.push({ at: a, side: b.x > a.x ? 'e' : 's', difficulty: pick(rng, p.lockDifficulty) });
  }
  return locks;
}

function level(rng: Rng, site: CrawlSite, p: CrawlProfile, index: number): CrawlLevel {
  const { width: w, height: h } = p;
  const edges = maze(rng, w, h);
  decorate(rng, edges, w, h);
  // Crawl sites have no searching: hidden doors stay walls.
  for (const [key, g] of [...edges]) if (g === 's') edges.delete(key);
  const up = { x: rng.int(0, w - 1), y: rng.int(0, h - 1) };
  const dist = distances(edges, w, h, up);
  const last = index === p.levels - 1;
  const far = [...dist.entries()].sort((a, b) => b[1] - a[1])[0] as [string, number];
  const down = last ? null : cellOf(far[0]);
  const used = new Set([`${up.x},${up.y}`, ...(down ? [`${down.x},${down.y}`] : [])]);
  // Nothing waits right at the foot of the stairs.
  const free = [...dist.entries()].filter(([k, d]) => d >= 2 && !used.has(k)).map(([k]) => k);
  const features: CrawlFeature[] = [];
  const place = (n: number, make: (at: Cell) => CrawlFeature) => {
    for (let i = 0; i < n && free.length > 0; i++) features.push(make(takeCell(rng, free)));
  };
  const group = (): CrawlLine =>
    p.groups[
      weightedPick(
        rng,
        p.groups.map((g) => g.weight),
      )
    ] as CrawlLine;
  place(p.foes, (at) => ({ kind: 'foes', at, foes: group() }));
  place(p.caches, (at) => ({ kind: 'cache', at, loot: p.loot }));
  place(p.safes, (at) => ({
    kind: 'safe',
    at,
    difficulty: pick(rng, p.lockDifficulty),
    loot: p.safeLoot,
  }));
  place(p.traps, (at) => ({ kind: 'trap', at, trap: pick(rng, p.trapKinds) }));
  place(p.sentries, (at) => ({ kind: 'sentry', at, sentry: pick(rng, p.sentryKinds) }));
  place(p.cameras, (at) => ({ kind: 'camera', at }));
  const locks = lockDoors(rng, edges, p, up);
  // The boss takes the farthest square left (free runs near to far), with no dice: the rest of the
  // level is the same without one.
  if (last && p.boss)
    features.push({ kind: 'boss', at: cellOf(free.at(-1) as string), rung: p.boss });
  // A raider camp's vehicle takes the farthest square left the same way.
  else if (last && p.vehicle) features.push({ kind: 'vehicle', at: cellOf(free.at(-1) as string) });
  // Foes come first on the list, so a place in it past `keep` is one of theirs to drop.
  const { keep = p.foes } = p;
  const glyphs = new Map([[`${up.x},${up.y}`, '<']]);
  if (down) glyphs.set(`${down.x},${down.y}`, '>');
  return {
    id: `level-${index + 1}`,
    name: `${site.name}, level ${index + 1}`,
    rows: render(edges, w, h, glyphs),
    features: features.filter((f, i) => f.kind !== 'foes' || i < keep),
    locks,
  };
}

/** A generated site's levels for a seed: the same seed, the same site. */
export function generateLevels(site: CrawlSite, p: CrawlProfile, seed: string): CrawlLevel[] {
  const rng = createRng(`${site.id}:${seed}`);
  return Array.from({ length: p.levels }, (_, i) => level(rng, site, p, i));
}

/** How many stockings of a site stay drawn. */
const KEPT = 4;
const drawn = new WeakMap<CrawlProfile, Map<string, readonly CrawlLevel[]>>();

/** Shuts a level against changes, all but the content's own foes and loot in it. */
function shut(l: CrawlLevel): CrawlLevel {
  for (const x of [...l.features, ...l.locks]) {
    Object.freeze(x.at);
    Object.freeze(x);
  }
  for (const list of [l.rows, l.features, l.locks]) Object.freeze(list);
  return Object.freeze(l);
}

/** generateLevels, drawn once for a profile and seed and shared, so read only. */
export function drawnLevels(site: CrawlSite, p: CrawlProfile, seed: string): readonly CrawlLevel[] {
  const known = drawn.get(p) ?? new Map<string, readonly CrawlLevel[]>();
  drawn.set(p, known);
  const key = JSON.stringify([site.id, site.name, seed]);
  const levels = known.get(key) ?? Object.freeze(generateLevels(site, p, seed).map(shut));
  known.set(key, levels);
  if (known.size > KEPT) known.delete(known.keys().next().value as string);
  return levels;
}
