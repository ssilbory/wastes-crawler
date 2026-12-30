// The pixel overland's icons and its light (docs/presentation-plan.md, V8). Icons sit on a layer
// of their own over the land: towns, dungeon mouths, groves, lairs, camps, roads off the map,
// wrecks, and the compass. The traveler has its own frame, so moving the party never redraws the land.
// All but lamplit windows are lit by the hour (hex-art.ts's tint for the quarter) through the material
// ramps: a warm morning, a plain day, a red evening, a dim blue night. Hexes only seen show paler,
// as the chart's wash did, and fog dims less than the land, so the known world stands out at night.
import type { DayTint } from '../hex-art.ts';
import { placeIcons, type HexCell, type PlaceArt } from '../hex-view.ts';
import { heightOf, ICONS, TOWN_LIGHTS, widthOf } from './bitmaps.ts';
import { blit } from './blit.ts';
import { BEYOND, newFrame, type Frame } from './frame.ts';
import { UNIT } from './hexgrid.ts';
import { FOG, SEEN } from './overland.ts';
import { glows, hex, step, type Mat, type Rgb } from './palette.ts';
import { paletteFor } from './shade.ts';

/** The places' icons over a map `w` by `h` map units, on a clear layer; towns may have lamps lit. */
export function marksFrame(
  cells: readonly HexCell[],
  size: number,
  w: number,
  h: number,
  lit = false,
): Frame {
  const f = newFrame(Math.ceil(w / UNIT), Math.ceil(h / UNIT));
  for (const c of cells) {
    for (const { kind, art, dx, dy } of placeIcons(c)) {
      if (kind === 'party') continue;
      const [x, y] = [(c.cx + dx * size) / UNIT, (c.cy + dy * size) / UNIT];
      blit(f, ICONS[art], x, y, 0);
      if (lit && kind === 'town') blit(f, TOWN_LIGHTS, x, y, 0);
    }
  }
  blit(f, ICONS.compass, (w - size * 1.9) / UNIT, (size * 1.9) / UNIT, 0);
  return f;
}

/** The width of the ordered dither's pattern, in pixels (palette.ts). */
const DITHER = 4;

/**
 * The traveler alone with its top-left on the map's pixel (x, y), and the pixel its frame starts
 * on. That start keeps step with the dither, so its shading matches the layers beneath. Clear
 * pixels all round keep its outline sharp when scaled.
 */
export function travelerFrame(art: PlaceArt, x: number, y: number) {
  const b = ICONS[art];
  const left = (Math.floor(x / DITHER) - 1) * DITHER;
  const top = (Math.floor(y / DITHER) - 1) * DITHER;
  const frame = newFrame(widthOf(b) + 2 * DITHER + 1, heightOf(b) + 2 * DITHER + 1);
  blit(frame, b, x - left + widthOf(b) / 2, y - top + heightOf(b) / 2, 0);
  return { frame, left, top };
}

/** The colour the hour casts and how bright it leaves the land. */
export interface OverlandLight {
  tint: string;
  bright: number;
}

/** `a` mixed `t` of the way to `b`, as '#rrggbb'. */
export function mixHex(a: string, b: string, t: number): string {
  const [x, y] = [hex(a), hex(b)];
  return `#${x
    .map((c, i) => Math.round(c + ((y[i] as number) - c) * t))
    .map((c) => c.toString(16).padStart(2, '0'))
    .join('')}`;
}

/** The light for the quarter of the day's tint: none at all is plain daylight. */
export function overlandLight(tint?: DayTint): OverlandLight {
  if (!tint || tint.opacity === 0) return { tint: '#ffffff', bright: 1 };
  return {
    tint: mixHex('#ffffff', tint.color, Math.min(1, tint.opacity * 2)),
    bright: 1 - tint.opacity * 0.9,
  };
}

/** A pixel's brightness before it is dithered, by whether its hex is visited, seen, or fogged. */
export function overlandLevel(level: number, depth: number, bright: number): number {
  if (depth === FOG) return level * (0.6 + 0.4 * bright);
  if (depth === SEEN) return (0.32 + 0.68 * level) * bright;
  return level * bright;
}

/**
 * A layer as RGBA under the hour's light; pixels never laid are clear. Lit windows keep their own
 * color, at `lamps` of full brightness.
 */
export function overlandRGBA(
  f: Frame,
  light: OverlandLight,
  lamps = 1,
): Uint8ClampedArray<ArrayBuffer> {
  const pal = paletteFor(light.tint);
  const out = new Uint8ClampedArray(f.width * f.height * 4);
  for (let y = 0; y < f.height; y++)
    for (let x = 0; x < f.width; x++) {
      const i = y * f.width + x;
      const depth = f.depth[i] as number;
      if (depth === BEYOND) continue;
      const [mat, level] = [f.mat[i] as Mat, f.level[i] as number];
      const v = glows(mat) ? level * lamps : overlandLevel(level, depth, light.bright);
      out.set((pal[mat] as Rgb[])[step(v, x, y)] as Rgb, i * 4);
      out[i * 4 + 3] = 255;
    }
  return out;
}
