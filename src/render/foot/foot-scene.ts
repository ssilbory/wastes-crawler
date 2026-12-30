// Where everyone stands in a Chrome fight on foot: the crew on the left and the foes on the right,
// each in a column for their range band (docs/rules-adaptation.md, Chrome Wastes: Range bands) with
// melee in the middle. It fits any window: as large as it can draw them, then narrower, then with
// the ones who don't fit behind a "+N more". Pure: sizes in CSS pixels, from the top left.
import type { CoverArt } from '../../data/schemas/cwn/index.ts';
import type { Side } from '../../game/cwn/combat/types.ts';
import type { Band } from '../../rules/cwn/bands.ts';
import { pieceWidth, pieceHeight, PIECES } from './cover-art.ts';
import { cellsOf, showing, type Free, type Stander } from './foot-cells.ts';
import {
  columnsFor,
  EMPTY,
  FOOT,
  GAP,
  GROUPS,
  LABELS,
  PIXEL,
  PLAN,
  PLATES,
  shapeFor,
  SPREAD,
  type PlateSize,
} from './foot-shape.ts';

/** The height of a "+N more" at someone's feet. */
const UNDER = 25;

/** A piece as drawn: the middle of its foot, and art pixels to 48 units. */
export interface Piece {
  art: CoverArt;
  x: number;
  y: number;
  size: number;
}

/** Free cover in the scene, with a tag over it. */
export interface FreeCell {
  spot: string;
  side: Side;
  piece: Piece;
  tag: Box;
  cell: Box;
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
  /** Over a foe's plate, for what it means to do, in a fight where they show it. */
  plan: Box | null;
  /** All of its cell, to press. */
  cell: Box;
  /** The cover in front of them. */
  piece: Piece | null;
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
  plate: PlateSize;
  columns: Column[];
  standing: Standing[];
  more: More[];
  free: FreeCell[];
}

/** How far on each side's crowded bands have been turned, by `turnKey`. */
export type Turned = Readonly<Record<string, number>>;
export const turnKey = (side: Side, band: Band) => `${side}-${band}`;

/** The tag over free cover: "Free", a shield, and its number, or only the last two. */
const TAG = { full: { w: 90, h: 24 }, mid: { w: 84, h: 22 }, small: { w: 46, h: 19 } };
/** How far behind their cover someone stands, against the size they're drawn at. */
const BACK = 0.13;

/** The size of a piece in a cell this wide. */
const fitted = (art: CoverArt, size: number, room: number) =>
  size * Math.min(1, room / (pieceWidth(art, size) * PIXEL));

export interface Window {
  w: number;
  h: number;
  /** How much larger than usual the text is. */
  text?: number;
}

/** The ground's cover: what is free, and how many pieces the side with the most has. */
export interface Covers {
  free: readonly Free[];
  pieces: number;
  /** The foes show what they mean to do. */
  plans?: boolean;
}

const countOf = (all: readonly Stander[], side: Side) => all.filter((s) => s.side === side).length;

/** Lays everyone out in a window, with the cover on the ground between them. */
export function footScene(
  all: readonly Stander[],
  { w, h, text = 1 }: Window,
  turned: Turned = {},
  covers: Covers = { free: [], pieces: 0 },
): FootScene {
  const most = Math.max(countOf(all, 'party'), countOf(all, 'enemy'), 1);
  const { rows, size, plate, tall, ...shape } = shapeFor(most, covers.pieces, {
    ...{ w, h, text },
    plans: covers.plans === true,
  });
  const p = PLATES[plate];
  const groups = GROUPS.map((g) => {
    const here = (x: { side: Side; band: Band }) => x.side === g.side && x.band === g.band;
    return { ...g, list: all.filter(here), free: covers.free.filter(here) };
  });
  const empty = EMPTY[plate] * text;
  const {
    cols,
    spare,
    free: frees,
  } = columnsFor({
    people: groups.map((g) => g.list.length),
    free: groups.map((g) => g.free.length),
    ...{ rows, w, empty },
    least: (p.least + GAP) * (text > 1 ? (text + 1) / 2 : 1),
    fair: (p.fair + GAP) * text,
  });
  const cellW = Math.min(spare / Math.max(1, sum(cols)), p.w * text * 1.9);
  const widths = LABELS.map((_, c) => sumOf(cols, c) * cellW || empty);
  // What no one needs goes to the ground between them.
  const rest = (w - sum(widths)) / LABELS.length;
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
  const used = Math.max(
    1,
    ...groups.map((g, i) => Math.ceil((g.list.length + (frees[i] as number)) / (cols[i] || 1))),
  );
  const pitch = Math.min(shape.pitch * SPREAD, (shape.pitch * rows) / Math.min(rows, used));
  const out: FootScene = {
    size,
    plate,
    columns,
    horizon: Math.max(20, Math.round(ground - (Math.min(rows, used) - 1) * pitch - size * PIXEL)),
    standing: [],
    more: [],
    free: [],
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
    const best = [...g.free].sort((a, b) => Number(b.heavy) - Number(a.heavy) || a.order - b.order);
    const cells = cellsOf(shown, best.slice(0, frees[i]), under ? 0 : hidden);
    const deep = Math.min(rows, Math.ceil(cells.length / n));
    const facing = g.side === 'party' ? 1 : -1;
    cells.forEach((what, k) => {
      const row = Math.floor(k / n);
      const inRow = Math.min(n, cells.length - row * n);
      const step = width / inRow;
      // Rows lean on each other's gaps where there's room, so a band isn't a grid.
      const lean = Math.min(18, Math.max(0, (step - plateW - GAP) / 2)) * (row % 2 ? 1 : -1);
      const x = Math.round(x0 + step * ((k % n) + 0.5) + (n > inRow ? 0 : lean));
      const y = Math.round(ground - (deep - 1 - row) * pitch);
      /** A box `bw` by `bh` over something `up` high standing here. */
      const over = (up: number, bw: number, bh: number, top = 1): Box => {
        const left = Math.max(1, Math.min(w - bw - 1, Math.round(x - bw / 2)));
        return { x: left, y: Math.max(top, Math.round(y - up - bh - 3)), w: bw, h: Math.round(bh) };
      };
      const cellUnder = (b: Box): Box => ({
        ...over(0, plateW, 0),
        y: b.y,
        h: y + 4 - b.y,
      });
      const room = Math.min(width / n, plateW * 1.7) - GAP;
      if ('more' in what) {
        const box = over(size * PIXEL, plateW, plateH);
        out.more.push({ side: g.side, band: g.band, count: hidden, box });
      } else if ('free' in what) {
        const { spot, art } = what.free;
        const piece = { art, x, y, size: fitted(art, size, room) };
        const { w: tw, h: th } = TAG[plate];
        const tag = over(
          pieceHeight(art, piece.size) * PIXEL,
          Math.min(plateW, tw * text),
          th * text,
        );
        out.free.push({ spot, side: g.side, piece, tag, cell: cellUnder(tag) });
      } else {
        const s = what.at;
        const art = s.behind?.art;
        const drawn = Math.min(size, tall / (s.size + (art ? BACK : 0)));
        const wide = art ? fitted(art, size, room) : 0;
        const back = art ? Math.round(size * BACK) * PIXEL : 0;
        // Whoever is at one end of their cover shares the cell's middle with it.
        const aside = art ? (facing * PIECES[art].at * wide * PIXEL) / 48 / 2 : 0;
        const height = back + (drawn * PIXEL * s.size * (46 - s.top)) / 48;
        const line = covers.plans && (g.side === 'enemy' || s.tagged) ? PLAN[plate] * text : 0;
        const box = over(Math.max(height, under ? UNDER : 0), plateW, plateH, 1 + line);
        const plan = line ? { ...box, y: box.y - line, h: line } : null;
        out.standing.push({
          ...{ id: s.id, side: g.side, size: drawn, plate: box, plan, cell: cellUnder(box) },
          ...{ x: Math.round(x + aside), y: y - back },
          piece: art ? { art, x: Math.round(x - aside), y, size: wide } : null,
        });
        if (under)
          out.more.push({
            ...{ side: g.side, band: g.band, count: hidden },
            box: { x: box.x, y: y - UNDER + 4, w: plateW, h: UNDER },
          });
      }
    });
  });
  return { ...out, standing: widened(out, w) };
}

/** Lets a plan's words run on past its plate, short of whatever is beside it. */
function widened({ standing, more, free }: FootScene, w: number): Standing[] {
  const boxes = [
    ...standing.flatMap((s) => (s.plan ? [s.plate, s.plan] : [s.plate])),
    ...more.map((m) => m.box),
    ...free.map((f) => f.tag),
  ];
  return standing.map((s) => {
    const { plan } = s;
    if (!plan) return s;
    const beside = boxes.filter((b) => b.x > plan.x && b.y < plan.y + plan.h && plan.y < b.y + b.h);
    const end = Math.min(w - 1, plan.x + plan.w * 1.4, ...beside.map((b) => b.x - GAP));
    return { ...s, plan: { ...plan, w: Math.max(plan.w, Math.floor(end - plan.x)) } };
  });
}

const sum = (ns: readonly number[]) => ns.reduce((a, b) => a + b, 0);
const sumOf = (cols: readonly number[], column: number) =>
  GROUPS.reduce((n, g, i) => n + (g.column === column ? (cols[i] as number) : 0), 0);
