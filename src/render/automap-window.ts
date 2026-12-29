// The part of a level map a phone shows, for the dungeon automap and the Chrome crawl map alike
// (docs/presentation-plan.md, V4; Sam's call: on a phone the map is the main way about). The whole
// level drawn across a phone's width leaves each square too small to tap, so the phone frames what
// has been seen and what Query the Skull marked on it, a square of margin round them, and follows
// the party or crew once that grows past a dozen squares a side, keeping the nearest marks in view
// while they fit. Presentation only.
import type { Cell } from '../rules/grid.ts';
import { MAP_CELL, type Automap } from './automap-view.ts';

/** The fewest and the most squares a side the window shows, where the level has that many. */
export const WINDOW_LEAST = 7;
export const WINDOW_MOST = 12;

/** A window on the map, in the map's own units (`size` to a square, MAP_CELL by default). */
export interface MapWindow {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The first and last squares framed along one side, with a square of margin, kept on the level. */
const framed = (lo: number, hi: number, n: number): [number, number] => [
  Math.max(0, lo - 1),
  Math.min(n - 1, hi + 1),
];

/**
 * Along one side: the first square shown and how many, from the squares to frame there (`lo` to
 * `hi`, the party's among them) and those to keep in view when they don't fit (`keep`, the party's
 * and the nearest marks') out of `n` on the level.
 */
function span(lo: number, hi: number, keep: [number, number], at: number, n: number) {
  const [from, to] = framed(lo, hi, n);
  const seen = to - from + 1;
  const count = Math.min(n, Math.max(WINDOW_LEAST, Math.min(WINDOW_MOST, seen)));
  const [first, last] = framed(keep[0], keep[1], n);
  // Centred on what's framed while it fits; else on the party, slid to keep the nearest marks.
  const start =
    seen <= count
      ? from - Math.floor((count - seen) / 2)
      : Math.max(last - count + 1, Math.min(first, at - Math.floor(count / 2)));
  return [Math.min(Math.max(0, start), n - count), count] as const;
}

const fits = (cells: readonly Cell[], axis: 'x' | 'y', n: number) => {
  const [from, to] = framed(
    Math.min(...cells.map((c) => c[axis])),
    Math.max(...cells.map((c) => c[axis])),
    n,
  );
  return to - from + 1 <= WINDOW_MOST;
};

/** The marks to keep in view with the party: nearest first, each that still fits the window. */
function nearestMarks(marks: readonly Cell[], at: Cell, w: number, h: number): Cell[] {
  const far = (c: Cell) => Math.abs(c.x - at.x) + Math.abs(c.y - at.y);
  // Ties go north-west first, row by row, so the pick never depends on the marks' order.
  const order = [...marks].sort((a, b) => far(a) - far(b) || a.y - b.y || a.x - b.x);
  return order.reduce<Cell[]>((kept, c) => {
    const more = [at, ...kept, c];
    return fits(more, 'x', w) && fits(more, 'y', h) ? [...kept, c] : kept;
  }, []);
}

/**
 * The window a phone shows of a level map, framing the seen squares, what Query the Skull marked
 * (the stairs it named and the caches it located, seen or not), and the party or crew.
 */
export function automapWindow(
  map: {
    width: number;
    height: number;
    cells: readonly Cell[];
    named?: readonly Cell[];
    located?: readonly Cell[];
    sensed?: readonly Cell[];
  },
  at: Cell,
  size = MAP_CELL,
): MapWindow {
  const [w, h] = [map.width / size, map.height / size];
  const kept = [
    at,
    ...nearestMarks(
      [...(map.named ?? []), ...(map.located ?? []), ...(map.sensed ?? [])],
      at,
      w,
      h,
    ),
  ];
  const all = [...kept, ...map.cells];
  const side = (axis: 'x' | 'y', n: number) =>
    span(
      Math.min(...all.map((c) => c[axis])),
      Math.max(...all.map((c) => c[axis])),
      [Math.min(...kept.map((c) => c[axis])), Math.max(...kept.map((c) => c[axis]))],
      at[axis],
      n,
    );
  const [x, width] = side('x', w);
  const [y, height] = side('y', h);
  return { x: x * size, y: y * size, width: width * size, height: height * size };
}

/** Fit the known area on a full map. Leave enough room for the scale and compass. */
export function knownWindow(map: Automap, at: Cell): MapWindow {
  const all = [at, ...map.cells, ...map.named, ...map.located, ...map.sensed];
  const side = (axis: 'x' | 'y') => {
    const values = all.map((c) => c[axis]);
    const min = Math.min(...values) - 1;
    const length = Math.max(...values) - min + 2;
    const count = Math.max(WINDOW_LEAST, length);
    return [(min - Math.floor((count - length) / 2)) * MAP_CELL, count * MAP_CELL] as const;
  };
  const [x, width] = side('x');
  const [y, height] = side('y');
  return { x, y, width, height };
}
