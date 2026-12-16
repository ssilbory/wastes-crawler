// Which squares of a level can be walked to. The rest of its rectangle is solid rock, which no map
// in either game shows (src/game/dungeon/reach.ts, src/render/crawl-marks.ts).
import type { LevelMap } from './dungeon-map.ts';
import type { Cell, Facing } from './schemas/index.ts';

const STEP: Record<Facing, [number, number]> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
const FACINGS: Facing[] = ['n', 'e', 's', 'w'];
const keyOf = (c: Cell) => `${c.x},${c.y}`;

/** Every square of a level's rectangle, row by row. */
export const cellsOf = (m: LevelMap): Cell[] =>
  Array.from({ length: m.width * m.height }, (_, i) => ({
    x: i % m.width,
    y: Math.floor(i / m.width),
  }));

/** The squares reached from `from` through anything but walls: doors, locked and secret ones too. */
export function reachable(m: LevelMap, from: readonly Cell[]): Set<string> {
  const seen = new Set(from.map(keyOf));
  const queue = [...from];
  for (let c = queue.shift(); c; c = queue.shift()) {
    for (const f of FACINGS) {
      const [dx, dy] = STEP[f];
      const next = { x: c.x + dx, y: c.y + dy };
      // A level's outer edge is always wall, so `next` is never off it.
      if (m.edge(c, f) === 'wall' || seen.has(keyOf(next))) continue;
      seen.add(keyOf(next));
      queue.push(next);
    }
  }
  return seen;
}

const fromStairs = new WeakMap<LevelMap, ReadonlySet<string>>();

/** The squares reached from the stairs, kept for each parsed map, and from any of `also`. */
export function levelReach(m: LevelMap, also: readonly Cell[] = []): ReadonlySet<string> {
  let base = fromStairs.get(m);
  if (!base) {
    const stairs = cellsOf(m).filter((c) => m.cell(c) === 'up' || m.cell(c) === 'down');
    base = reachable(m, stairs);
    fromStairs.set(m, base);
  }
  const known = base;
  const rest = also.filter((c) => !known.has(keyOf(c)));
  return rest.length === 0 ? known : new Set([...known, ...reachable(m, rest)]);
}
