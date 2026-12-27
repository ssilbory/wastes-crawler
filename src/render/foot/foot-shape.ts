// How large a Chrome fight on foot is drawn, in how many rows and columns, for the window and the
// number of people and pieces of cover in it (foot-scene.ts). Pure: sizes in CSS pixels.
import type { Side } from '../../game/cwn/combat/types.ts';
import type { Band } from '../../rules/cwn/bands.ts';

/** Screen pixels to one of the art's. */
export const PIXEL = 2;
/** More than this many on a side is a crowd. */
const FEW = 5;

/** How much room a name plate has. */
export type PlateSize = 'full' | 'mid' | 'small';

type Plates = Record<
  PlateSize,
  { w: number; h: number; least: number; largest: number; fair: number }
>;
/**
 * A name plate's width and height, the narrowest it goes, the largest figure under it, and the
 * narrowest it goes to make room for free cover.
 */
export const PLATES: Plates = {
  full: { w: 128, h: 42, least: 108, largest: 64, fair: 124 },
  mid: { w: 114, h: 38, least: 92, largest: 50, fair: 108 },
  small: { w: 82, h: 34, least: 54, largest: 40, fair: 62 },
};
/** The height of a foe's plan, over its plate. */
export const PLAN = { full: 20, mid: 18, small: 15 };
/** How much farther apart rows may stand than they need to. */
export const SPREAD = 1.35;
/** The smallest figure that still reads as one. */
const LEAST = 22;
export const GAP = 4;
/** An empty band keeps room for its name. */
export const EMPTY = { full: 74, mid: 74, small: 33 };
/** The bands' names along the bottom. */
export const FOOT = { full: 24, mid: 24, small: 18 };

export const GROUPS: readonly { side: Side; band: Band; column: number }[] = [
  { side: 'party', band: 'far', column: 0 },
  { side: 'party', band: 'close', column: 1 },
  { side: 'party', band: 'melee', column: 2 },
  { side: 'enemy', band: 'melee', column: 2 },
  { side: 'enemy', band: 'close', column: 3 },
  { side: 'enemy', band: 'far', column: 4 },
];
export const LABELS = ['Far', 'Close', 'Melee', 'Close', 'Far'] as const;

interface Shape {
  rows: number;
  size: number;
  plate: PlateSize;
  pitch: number;
  /** The most anyone may stand, a leader or a great beast included. */
  tall: number;
}

/** The scene's box, how large its text is, and whether foes show their plans in it. */
export interface Room {
  w: number;
  h: number;
  text: number;
  plans: boolean;
}

/** How large everyone is drawn, in how many rows, with `cells` on a side to find room for. */
function shapeWith(cells: number, crowd: boolean, { w, h, text, plans }: Room): Shape {
  const small = w < 760 * text;
  const shapes: (Shape & { fits: boolean })[] = [];
  for (let rows = 1; rows <= 6; rows++) {
    const kind = small ? 'small' : crowd || h < 400 * text ? 'mid' : 'full';
    const p = PLATES[kind];
    // Only the back row's plans need room of their own: the rest go over the feet behind them.
    const pitch = (h - (FOOT[kind] + (plans ? PLAN[kind] : 0)) * text) / rows;
    const cell = (p.w + GAP) * text;
    const tall = (pitch - p.h * text - GAP) / PIXEL;
    // A leader stands a little over the rest even where there's no room to spare.
    const size = Math.floor(Math.min(p.largest, tall * 0.94, (cell * 0.92) / PIXEL));
    const across = 2 * Math.ceil(cells / rows) + (small ? 0.4 : 1);
    if (size >= LEAST || rows === 1)
      shapes.push({ rows, size, plate: kind, pitch, tall, fits: across * cell <= w });
  }
  // One long row reads as a line-up, not a fight.
  const deep = shapes.filter((s) => s.rows > 1 || shapes.length === 1);
  return (deep.find((s) => s.fits) ?? deep.at(-1)) as Shape;
}

/**
 * The shape for `most` people on a side and `pieces` of cover, from how many there are and nothing
 * that moves. Half the cover gets room of its own, unless that would draw everyone much smaller.
 */
export function shapeFor(most: number, pieces: number, room: Room): Shape {
  const bare = shapeWith(most, most > FEW, room);
  const roomy = shapeWith(most + Math.ceil(pieces / 2), most > FEW, room);
  return roomy.size >= bare.size * 0.8 ? roomy : bare;
}

/** How wide the bands with anyone in them may be together. */
const spareFor = (cols: readonly number[], w: number, empty: number): number =>
  w - empty * LABELS.filter((_, c) => GROUPS.every((g, i) => g.column !== c || !cols[i])).length;

const total = (cols: readonly number[]) => cols.reduce((a, b) => a + b, 0);

interface Across {
  /** How many people, and how many pieces of free cover, each group has. */
  people: readonly number[];
  free: readonly number[];
  rows: number;
  w: number;
  /** The narrowest a column goes for people, and for free cover. */
  least: number;
  fair: number;
  empty: number;
}

/**
 * Columns of cells for each group: enough for all its people, then fewer until they fit across, then
 * more for free cover where there's room left.
 */
export function columnsFor({ people, free, rows, w, least, fair, empty }: Across) {
  const cols = people.map((n) => Math.ceil(n / rows));
  while (total(cols) * least > spareFor(cols, w, empty) && Math.max(...cols) > 1) {
    // The band with the least hidden so far gives up a column first.
    const at = cols.reduce((best, n, i) => {
      const hidden = (k: number, c: number) => (people[k] as number) - c * rows;
      if (n < 2) return best;
      return best < 0 || hidden(i, n - 1) < hidden(best, (cols[best] as number) - 1) ? i : best;
    }, -1);
    cols[at] = (cols[at] as number) - 1;
  }
  const seen = (i: number) =>
    Math.min(free[i] as number, Math.max(0, (cols[i] as number) * rows - (people[i] as number)));
  const wider = (i: number) => cols.map((n, k) => (k === i ? n + 1 : n));
  // The crew's own come first, then where there are people to use them.
  const rank = (i: number) => (GROUPS[i]?.side === 'party' ? 0 : 2) + (people[i] ? 0 : 1);
  for (;;) {
    const next = GROUPS.map((_, i) => i)
      .filter((i) => {
        const more = wider(i);
        const hides = (people[i] as number) > (cols[i] as number) * rows;
        const lacks = seen(i) < (free[i] as number) && !hides;
        return lacks && total(more) * fair <= spareFor(more, w, empty);
      })
      .sort((x, y) => rank(x) - rank(y) || seen(x) - seen(y))[0];
    if (next === undefined) break;
    cols[next] = (cols[next] as number) + 1;
  }
  return { cols, free: cols.map((_, i) => seen(i)), spare: spareFor(cols, w, empty) };
}
