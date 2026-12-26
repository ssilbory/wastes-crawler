// A figure on foot filled into whole pixels, outlined and lit from the upper left, through the
// pixel view's own pipeline (src/render/pixel/sprites.ts). The UI supplies the rasterizer.
import { compose, parseTransform, type Affine } from '../pixel/affine.ts';
import { BEYOND, newFrame } from '../pixel/frame.ts';
import type { Mat, Rgb } from '../pixel/palette.ts';
import { band } from '../pixel/portrait.ts';
import { paletteFor } from '../pixel/shade.ts';
import { drawSprite, type Rasterize } from '../pixel/sprites.ts';
import type { FootFigure } from './foot-figure.ts';

/** Low sun outdoors, and lamps underground. */
export const LIGHT = { street: '#ffdcb8', tunnel: '#ffe2b0' } as const;
export type Place = keyof typeof LIGHT;

/** The part of the 48-unit box, and past it, that a figure and its gun can reach. */
const REACH = { x: -5, y: -6, w: 60, h: 56 };
/** Where its feet stand in the box. */
const FEET = { x: 24, y: 46 };
const PAD = 2;

export interface Baked {
  width: number;
  height: number;
  rgba: Uint8ClampedArray<ArrayBuffer>;
  /** The pixel its feet stand on. */
  foot: { x: number; y: number };
}

const SIDEWAYS = parseTransform('translate(0,14) rotate(-90,24,24)');
/** On its back, on the same ground. */
const over = (top: number) => parseTransform(`translate(0,${FEET.y + top}) scale(1,-1)`);
const STRUCK: Rgb = [255, 120, 90];

/** Draws a figure `size` pixels to its 48 units, facing right, or left with `flip`. */
export function bakeFigure(
  figure: FootFigure,
  size: number,
  { flip, struck, place }: { flip: boolean; struck: boolean; place: Place },
  raster: Rasterize,
): Baked {
  const s = (size * figure.size) / 48;
  const width = Math.ceil(REACH.w * s) + PAD * 2;
  const height = Math.ceil(REACH.h * s) + PAD * 2;
  const stand: Affine = flip
    ? [-s, 0, 0, s, width - PAD + REACH.x * s, PAD - REACH.y * s]
    : [s, 0, 0, s, PAD - REACH.x * s, PAD - REACH.y * s];
  const matrix =
    figure.pose === 'fallen' ? compose(stand, figure.upright ? SIDEWAYS : over(figure.top)) : stand;
  const box = { x: 0, y: 0, w: width, h: height };
  const f = newFrame(width, height);
  const layers = figure.parts.map((p) => {
    const [mat, level] = p.ink ?? (p.kind === 'cut' ? figure.cut : figure.body);
    return {
      shape: { d: p.d, stroke: p.kind === 'fill' ? null : (p.width as number), matrix, box },
      mat,
      level,
      body: p.kind !== 'cut',
    };
  });
  drawSprite(f, { depth: 1, relief: [1, 1], layers }, raster);
  const pal = paletteFor(LIGHT[place]);
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    if (f.depth[i] === BEYOND) continue;
    const mat = f.mat[i] as Mat;
    const ramp = figure.ramps[mat] ?? (pal[mat] as Rgb[]);
    const rgb = ramp[band(f.level[i] as number)] as Rgb;
    rgba.set(struck ? rgb.map((c, k) => c * 0.45 + (STRUCK[k] as number) * 0.6) : rgb, i * 4);
    rgba[i * 4 + 3] = 255;
  }
  return {
    width,
    height,
    rgba,
    foot: {
      x: Math.round(flip ? width - PAD + (REACH.x - FEET.x) * s : PAD + (FEET.x - REACH.x) * s),
      y: Math.round(PAD + (FEET.y - REACH.y) * s),
    },
  };
}
