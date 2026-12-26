// Where everyone stands in a Chrome fight on foot: the crew on the left and the foes on the right,
// each in a column for their range band (docs/rules-adaptation.md, Chrome Wastes: Range bands) with
// melee in the middle. It fits any window: as large as it can draw them, then narrower, then with
// the ones who don't fit behind a "+N more". Pure: sizes in CSS pixels, from the top left.
import type { Side } from '../../game/cwn/combat/types.ts';
import type { Band } from '../../rules/cwn/bands.ts';

/** Screen pixels to one of the art's. */
export const PIXEL = 2;
/** More than this many on a side is a crowd. */
const FEW = 5;

export interface Stander {
  id: string;
  side: Side;
  band: Band;
  /** Out of the fight: the first to go behind "+N more". */
  out: boolean;
  /** The acting operator and the target always show. */
  pinned: boolean;
  /** Hurt or missed in the last step, so among the first to show. */
  recent: boolean;
  /** Against the usual size, and how far down its 48-unit box its top is (foot-figure.ts). */
  size: number;
  top: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Standing {
  id: string;
  side: Side;
  /** The middle of the feet. */
  x: number;
  y: number;
  /** Art pixels to 48 units, before the figure's own size. */
  size: number;
  plate: Box;
  /** All of its cell, to press. */
  cell: Box;
}

/** Those of one side in one band who don't fit. */
export interface More {
  side: Side;
  band: Band;
  count: number;
  box: Box;
}

export interface Column {
  label: 'Far' | 'Close' | 'Melee';
  x0: number;
  x1: number;
}

export interface FootScene {
  size: number;
  /** Where the pavement meets the road. */
  horizon: number;
  plate: 'full' | 'mid' | 'small';
  columns: Column[];
  standing: Standing[];
  more: More[];
}

/** How far on each side's crowded bands have been turned, by `turnKey`. */
export type Turned = Readonly<Record<string, number>>;
export const turnKey = (side: Side, band: Band) => `${side}-${band}`;

type Plates = Record<FootScene['plate'], { w: number; h: number; least: number; largest: number }>;
/** A name plate's width and height, the narrowest it goes, and the largest figure under it. */
const PLATES: Plates = {
  full: { w: 128, h: 42, least: 108, largest: 64 },
  mid: { w: 114, h: 38, least: 92, largest: 50 },
  small: { w: 82, h: 34, least: 54, largest: 40 },
};
/** How much farther apart rows may stand than they need to. */
const SPREAD = 1.35;
/** The height of a "+N more" at someone's feet. */
const UNDER = 25;
/** The smallest figure that still reads as one. */
const LEAST = 22;
const GAP = 4;
/** An empty band keeps room for its name. */
const EMPTY = { full: 74, mid: 74, small: 33 };
/** The bands' names along the bottom. */
const FOOT = { full: 24, mid: 24, small: 18 };

const GROUPS: readonly { side: Side; band: Band; column: number }[] = [
  { side: 'party', band: 'far', column: 0 },
  { side: 'party', band: 'close', column: 1 },
  { side: 'party', band: 'melee', column: 2 },
  { side: 'enemy', band: 'melee', column: 2 },
  { side: 'enemy', band: 'close', column: 3 },
  { side: 'enemy', band: 'far', column: 4 },
];
const LABELS = ['Far', 'Close', 'Melee', 'Close', 'Far'] as const;

interface Shape {
  rows: number;
  size: number;
  plate: FootScene['plate'];
  pitch: number;
  /** The most anyone may stand, a leader or a great beast included. */
  tall: number;
}

const countOf = (all: readonly Stander[], side: Side) => all.filter((s) => s.side === side).length;

/** How large everyone is drawn, in how many rows, from how many there are and nothing that moves. */
function shapeFor(all: readonly Stander[], w: number, h: number, text: number): Shape {
  const most = Math.max(...(['party', 'enemy'] as const).map((s) => countOf(all, s)), 1);
  const small = w < 760 * text;
  const shapes: (Shape & { fits: boolean })[] = [];
  for (let rows = 1; rows <= 6; rows++) {
    const kind = small ? 'small' : most > FEW || h < 400 * text ? 'mid' : 'full';
    const p = PLATES[kind];
    const pitch = (h - FOOT[kind] * text) / rows;
    const cell = (p.w + GAP) * text;
    const tall = (pitch - p.h * text - GAP) / PIXEL;
    // A leader stands a little over the rest even where there's no room to spare.
    const size = Math.floor(Math.min(p.largest, tall * 0.94, (cell * 0.92) / PIXEL));
    const across = 2 * Math.ceil(most / rows) + (small ? 0.4 : 1);
    if (size >= LEAST || rows === 1)
      shapes.push({ rows, size, plate: kind, pitch, tall, fits: across * cell <= w });
  }
  // One long row reads as a line-up, not a fight.
  const deep = shapes.filter((s) => s.rows > 1 || shapes.length === 1);
  return (deep.find((s) => s.fits) ?? deep.at(-1)) as Shape;
}

/** Columns of people for each group: enough for all, then fewer until they fit across. */
function columnsFor(
  counts: readonly number[],
  rows: number,
  w: number,
  least: number,
  empty: number,
) {
  const cols = counts.map((n) => Math.ceil(n / rows));
  const spare = () => {
    const bare = LABELS.filter((_, c) => GROUPS.every((g, i) => g.column !== c || !cols[i]));
    return w - bare.length * empty;
  };
  const total = () => cols.reduce((a, b) => a + b, 0);
  while (total() * least > spare() && Math.max(...cols) > 1) {
    // The band with the least hidden so far gives up a column first.
    const at = cols.reduce((best, n, i) => {
      const hidden = (k: number, c: number) => (counts[k] as number) - c * rows;
      if (n < 2) return best;
      return best < 0 || hidden(i, n - 1) < hidden(best, (cols[best] as number) - 1) ? i : best;
    }, -1);
    cols[at] = (cols[at] as number) - 1;
  }
  return { cols, spare: spare() };
}

/** Some of a list from a place in it, going round from its end to its start. */
const around = <T>(list: readonly T[], from: number, many: number): T[] => {
  const at = from % list.length;
  return [...list.slice(at), ...list.slice(0, at)].slice(0, many);
};

/**
 * Who shows of a band with room for `room`, the last place going to "+N more" if some don't. Each
 * press of it brings on the next ones, round to the first; whoever is picked stays, unless that
 * would leave no room for anyone else.
 */
function showing(list: readonly Stander[], room: number, turned: number): Stander[] {
  if (list.length <= room) return [...list];
  const place = (s: Stander) => (s.recent ? 0 : s.out ? 2 : 1);
  const order = [...list].sort((a, b) => place(a) - place(b));
  const pinned = order.filter((s) => s.pinned);
  const others = order.filter((s) => !s.pinned);
  const seats = Math.max(1, room - 1);
  const free = seats - pinned.length;
  const shown =
    free > 0
      ? [...pinned, ...around(others, turned * free, free)]
      : around([...pinned, ...others], turned * seats, seats);
  return list.filter((s) => shown.includes(s));
}

/** Lays everyone out in a box `w` by `h`; `text` is how much larger than usual the text is. */
export function footScene(
  all: readonly Stander[],
  { w, h, text = 1 }: { w: number; h: number; text?: number },
  turned: Turned = {},
): FootScene {
  const { rows, size, plate, tall, ...shape } = shapeFor(all, w, h, text);
  const p = PLATES[plate];
  const groups = GROUPS.map((g) => ({
    ...g,
    list: all.filter((s) => s.side === g.side && s.band === g.band),
  }));
  const empty = EMPTY[plate] * text;
  const { cols, spare } = columnsFor(
    groups.map((g) => g.list.length),
    rows,
    w,
    (p.least + GAP) * (text > 1 ? (text + 1) / 2 : 1),
    empty,
  );
  const cellW = Math.min(
    spare /
      Math.max(
        1,
        cols.reduce((a, b) => a + b, 0),
      ),
    p.w * text * 1.9,
  );
  const widths = LABELS.map((_, c) => {
    const n = GROUPS.reduce((sum, g, i) => sum + (g.column === c ? (cols[i] as number) : 0), 0);
    return n > 0 ? n * cellW : empty;
  });
  // What no one needs goes to the ground between them.
  const rest = (w - widths.reduce((a, b) => a + b, 0)) / LABELS.length;
  let edge = 0;
  const columns = LABELS.map((label, c): Column => {
    const x0 = edge;
    edge += (widths[c] as number) + rest;
    return { label, x0: Math.round(x0), x1: Math.round(edge) };
  });
  const plateW = Math.floor(Math.min(p.w * text, cellW - GAP));
  const plateH = p.h * text;
  const ground = h - FOOT[plate] * text - 2;
  // Rows no one stands in leave the others farther apart.
  const used = Math.max(1, ...groups.map((g, i) => Math.ceil(g.list.length / (cols[i] || 1))));
  const pitch = Math.min(shape.pitch * SPREAD, (shape.pitch * rows) / Math.min(rows, used));
  const out: FootScene = {
    size,
    plate,
    columns,
    horizon: Math.max(20, Math.round(ground - (Math.min(rows, used) - 1) * pitch - size * PIXEL)),
    standing: [],
    more: [],
  };
  groups.forEach((g, i) => {
    const n = cols[i] as number;
    if (n === 0) return;
    const column = columns[g.column] as Column;
    // In melee the crew take the left of the column and the foes the right.
    const both = GROUPS.filter((x, k) => x.column === g.column && (cols[k] as number) > 0);
    const width = (column.x1 - column.x0) * (both.length > 1 ? n / sumOf(cols, g.column) : 1);
    const x0 = both.length > 1 && g.side === 'enemy' ? column.x1 - width : column.x0;
    const shown = showing(g.list, n * rows, turned[turnKey(g.side, g.band)] ?? 0);
    const hidden = g.list.length - shown.length;
    // With room for only one, the button for the rest goes at their feet.
    const under = hidden > 0 && n * rows === 1;
    const cells = shown.length + (hidden > 0 && !under ? 1 : 0);
    const deep = Math.min(rows, Math.ceil(cells / n));
    for (let k = 0; k < cells; k++) {
      const row = Math.floor(k / n);
      const inRow = Math.min(n, cells - row * n);
      const step = width / inRow;
      // Rows lean on each other's gaps where there's room, so a band isn't a grid.
      const lean = Math.min(18, Math.max(0, (step - plateW - GAP) / 2)) * (row % 2 ? 1 : -1);
      const x = Math.round(x0 + step * ((k % n) + 0.5) + (n > inRow ? 0 : lean));
      const y = Math.round(ground - (deep - 1 - row) * pitch);
      const s = shown[k];
      const left = Math.max(1, Math.min(w - plateW - 1, Math.round(x - plateW / 2)));
      const drawn = s ? Math.min(size, tall / s.size) : size;
      const height = s ? drawn * PIXEL * s.size * ((46 - s.top) / 48) : size * PIXEL;
      const over = y - Math.max(height, under ? UNDER : 0) - plateH - 3;
      const top = Math.max(1, Math.round(over));
      const box = { x: left, y: top, w: plateW, h: Math.round(plateH) };
      if (!s) {
        out.more.push({ side: g.side, band: g.band, count: hidden, box });
        continue;
      }
      const cell = { x: left, y: top, w: plateW, h: y + 4 - top };
      out.standing.push({ id: s.id, side: g.side, x, y, size: drawn, plate: box, cell });
      if (under)
        out.more.push({
          side: g.side,
          band: g.band,
          count: hidden,
          box: { x: left, y: y - UNDER + 4, w: plateW, h: UNDER },
        });
    }
  });
  return out;
}

const sumOf = (cols: readonly number[], column: number) =>
  GROUPS.reduce((sum, g, i) => sum + (g.column === column ? (cols[i] as number) : 0), 0);
