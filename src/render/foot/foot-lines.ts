// Where a shot leaves a figure on foot and where it lands (foot-scene.ts). Pure.
import { DROP } from './foot-art.ts';
import type { FootFigure } from './foot-figure.ts';
import type { Standing } from './foot-scene.ts';
import { PIXEL } from './foot-shape.ts';

export interface Point {
  x: number;
  y: number;
}

/** A gun's muzzle and a chest in the 48-unit box, from the middle of the feet. */
const MUZZLE = { x: 25, y: 26 };
const CHEST = { x: 0, y: 28 };
/** The middle of someone lying down, or of a beast or drone. */
const LOW = 0.42;

const unit = (s: Standing, f: Pick<FootFigure, 'size'>) => (s.size * f.size * PIXEL) / 48;

function at(s: Standing, f: FootFigure, from: Point): Point {
  const u = unit(s, f);
  const drop = f.pose === 'cover' ? DROP : 0;
  const tall = 46 - f.top;
  const up = f.pose === 'fallen' ? 8 : f.upright ? from.y - drop : tall * (1 - LOW);
  return {
    x: Math.round(s.x + (s.side === 'party' ? 1 : -1) * from.x * u),
    y: Math.round(s.y - up * u),
  };
}

export const muzzleOf = (s: Standing, f: FootFigure): Point => at(s, f, MUZZLE);
export const chestOf = (s: Standing, f: FootFigure): Point => at(s, f, CHEST);

/** Part of the way from one point to another, for an SVG path. */
export const along = (a: Point, b: Point, t: number): string =>
  `${(a.x + (b.x - a.x) * t).toFixed(1)} ${(a.y + (b.y - a.y) * t).toFixed(1)}`;

/** Where a big number goes: beside the target, on the side with room for it, and inside. */
export function numberAt(chest: Point, width: number, text: number): { x: number; y: number } {
  const room = text * 1.7;
  const right = chest.x + text * 0.8;
  return {
    x: Math.round(right + room < width ? right : Math.max(2, chest.x - text * 0.8 - room)),
    y: Math.round(Math.max(2, chest.y - text / 2)),
  };
}
