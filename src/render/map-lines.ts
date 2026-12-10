// The walls and doors of the squares seen on a level, and one fill under them, shared by the
// fantasy automap and the Chrome crawl map. Read-only.
import type { EdgeKind } from '../data/dungeon-map.ts';
import { FACINGS, type Cell, type Facing } from '../rules/grid.ts';

export interface MapLine {
  key: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'wall' | 'door';
}

/** The two ends of a square's edge, in pixels. */
function edgeLine(c: Cell, side: Facing, size: number): [number, number, number, number] {
  const [l, t, r, b] = [c.x * size, c.y * size, (c.x + 1) * size, (c.y + 1) * size];
  if (side === 'n') return [l, t, r, t];
  if (side === 's') return [l, b, r, b];
  if (side === 'w') return [l, t, l, b];
  return [r, t, r, b];
}

/** Each closed edge of the squares once: doors as doors, a secret door as the wall it looks. */
export function mapLines(
  squares: readonly Cell[],
  edge: (c: Cell, side: Facing) => EdgeKind,
  size: number,
): MapLine[] {
  const lines = new Map<string, MapLine>();
  for (const c of squares)
    for (const side of FACINGS) {
      const e = edge(c, side);
      if (e === 'open') continue;
      const [x1, y1, x2, y2] = edgeLine(c, side, size);
      const key = `${x1},${y1},${x2},${y2}`;
      lines.set(key, { key, x1, y1, x2, y2, kind: e === 'door' ? 'door' : 'wall' });
    }
  return [...lines.values()];
}

/** The walls alone as one SVG path. */
export const wallPath = (lines: readonly MapLine[]): string =>
  lines
    .filter((l) => l.kind === 'wall')
    .map(({ x1, y1, x2, y2 }) => `M${x1} ${y1}L${x2} ${y2}`)
    .join('');

/** The squares as one SVG path, so a translucent fill leaves no seams between them. */
export const floorPath = (squares: readonly Cell[], size: number): string =>
  squares.map(({ x, y }) => `M${x * size} ${y * size}h${size}v${size}h-${size}Z`).join('');
