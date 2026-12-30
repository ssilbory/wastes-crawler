// The fantasy items' icons (docs/presentation-plan.md, F7b): one to each kind of item, outlined and
// lit from the upper left, with small marks in the corners for quality and magic.
import type { ItemIcon, Quality } from '../../../data/schemas/index.ts';
import { MATERIAL } from '../character/inks.ts';
import { tilePixels } from '../tile.ts';
import { ARMOR } from './armor.ts';
import type { Sprite } from './sprite.ts';
import { SUPPLIES } from './supplies.ts';
import { TOOLS } from './tools.ts';
import { TREASURE } from './treasure.ts';
import { WAR_GEAR } from './war-gear.ts';
import { WEAPONS } from './weapons.ts';

export const ICON = 24;

export const SPRITES: Readonly<Record<ItemIcon, Sprite>> = {
  ...WEAPONS,
  ...WAR_GEAR,
  ...ARMOR,
  ...SUPPLIES,
  ...TOOLS,
  ...TREASURE,
};

/** What sets an item apart from the plain kind: how well it is made, and whether it is magic. */
export interface ItemMark {
  quality: Quality | null;
  magic: boolean;
}

const INK: Readonly<Record<string, number>> = {
  ...MATERIAL,
  a: 0x1f3b2a,
  b: 0x3f7a45,
  c: 0x8cc06a,
  d: 0x24435a,
  e: 0x3e7284,
  f: 0x78b0ac,
  O: 0xf08a3c,
  Y: 0xffdf83,
  x: 0x41386a,
  y: 0x6a5f98,
  z: 0xa49bc4,
  C: 0x9ff0e6,
};

const SPARK = ['...C...', '...C...', '..CWC..', 'CCWWWCC', '..CWC..', '...C...', '...C...'];
const STAR = ['...Y...', '..YYH..', 'YYYYHHH', '.YYHHH.', '.YHHHG.', '.HH.GG.', '.H...G.'];
const PATCH = ['vv...uu', 'vvv.uuu', '.vvuuu.', '..RFu..', '.uuuvv.', 'uuu.vvv', 'uu...vv'];
const corner = (rows: readonly string[], right: boolean, bottom: boolean) => {
  const wide = rows.map((row) => (right ? row.padStart(ICON - 1) : ` ${row}`).padEnd(ICON));
  const blank = Array<string>(ICON - rows.length - 1).fill('');
  return (bottom ? [...blank, ...wide, ''] : ['', ...wide, ...blank]).map((row) =>
    row.replaceAll(' ', '.').padEnd(ICON, '.'),
  );
};
const MARKS = {
  magic: corner(SPARK, false, false),
  mastercrafted: corner(STAR, true, true),
  'jury-rigged': corner(PATCH, true, true),
};

/** Darkens every empty pixel beside a filled one. */
function outline(pixels: Uint8ClampedArray<ArrayBuffer>): Uint8ClampedArray<ArrayBuffer> {
  const out = pixels.slice();
  const filled = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < ICON && y < ICON && pixels[(y * ICON + x) * 4 + 3] === 255;
  for (let y = 0; y < ICON; y++)
    for (let x = 0; x < ICON; x++)
      if (
        !filled(x, y) &&
        (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))
      )
        out.set([0x12, 0x0d, 0x12, 255], (y * ICON + x) * 4);
  return out;
}

export function iconPixels(icon: ItemIcon, mark?: ItemMark): Uint8ClampedArray<ArrayBuffer> {
  const sprite = SPRITES[icon];
  const [rows, dye] = 'dye' in sprite ? [sprite.rows, sprite.dye] : [sprite, []];
  const ink = { ...INK, ...Object.fromEntries(dye.map((color, i) => ['pqrs'.charAt(i), color])) };
  const pixels = outline(tilePixels(ICON, rows, ink));
  for (const kind of [mark?.magic && ('magic' as const), mark?.quality]) {
    if (!kind) continue;
    const over = outline(tilePixels(ICON, MARKS[kind], ink));
    for (let i = 0; i < over.length; i += 4)
      if (over[i + 3]) pixels.set(over.subarray(i, i + 4), i);
  }
  return pixels;
}
