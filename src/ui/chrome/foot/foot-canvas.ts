import { backdropPixels } from '../../../render/foot/backdrop.ts';
import type { FootFigure } from '../../../render/foot/foot-figure.ts';
import { PIXEL, type FootScene, type Standing } from '../../../render/foot/foot-scene.ts';
import { bakeFigure, type Place } from '../../../render/foot/foot-sprite.ts';
import { rasterize } from '../../world/pixel-raster.ts';

/** The rings and outlines of whoever acts and whoever is aimed at. */
const MARKS = { acting: '#ffc27a', target: '#ff5b47' } as const;

export interface Drawn {
  standing: Standing;
  figure: FootFigure;
  mark: keyof typeof MARKS | null;
  /** Lit up as a blow lands. */
  struck: boolean;
  /** Out of the scene: only their plate shows. */
  gone: boolean;
}

function sheet(rgba: Uint8ClampedArray<ArrayBuffer>, w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d')?.putImageData(new ImageData(rgba, w, h), 0, 0);
  return canvas;
}

interface Figure {
  image: HTMLCanvasElement;
  foot: { x: number; y: number };
}
const figures = new Map<string, Figure>();
let behind: { key: string; image: HTMLCanvasElement } | null = null;

function figureImage(d: Drawn, place: Place): Figure {
  const { figure, standing, struck } = d;
  const flip = standing.side === 'enemy';
  const key = JSON.stringify([figure, standing.size, flip, struck, place]);
  let drawn = figures.get(key);
  if (!drawn) {
    const baked = bakeFigure(figure, standing.size, { flip, struck, place }, rasterize);
    drawn = { image: sheet(baked.rgba, baked.width, baked.height), foot: baked.foot };
    // Every pose and weapon of a long fight adds to it.
    if (figures.size > 300) figures.clear();
    figures.set(key, drawn);
  }
  return drawn;
}

function backdrop(scene: FootScene, w: number, h: number, place: Place): HTMLCanvasElement {
  const columns = scene.columns.map((c) => ({
    label: c.label,
    x0: Math.round(c.x0 / PIXEL),
    x1: Math.round(c.x1 / PIXEL),
  }));
  const ground = { w, h, horizon: Math.round(scene.horizon / PIXEL), columns };
  const key = JSON.stringify([place, ground]);
  if (behind?.key !== key) behind = { key, image: sheet(backdropPixels(place, ground), w, h) };
  return behind.image;
}

/** A line around a drawn figure, `by` pixels wide, behind it. */
function outline(
  ctx: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  x: number,
  y: number,
  color: string,
  by: number,
) {
  const flat = document.createElement('canvas');
  flat.width = image.width;
  flat.height = image.height;
  const c = flat.getContext('2d');
  if (!c) return;
  c.drawImage(image, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = color;
  c.fillRect(0, 0, flat.width, flat.height);
  for (let dx = -by; dx <= by; dx++)
    for (let dy = -by; dy <= by; dy++)
      if (Math.abs(dx) + Math.abs(dy) <= by) ctx.drawImage(flat, x + dx, y + dy);
}

/** Draws the street or tunnel and everyone in it, the farthest first. */
export function paintScene(
  canvas: HTMLCanvasElement,
  scene: FootScene,
  place: Place,
  drawn: readonly Drawn[],
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx || canvas.width === 0 || canvas.height === 0) return;
  ctx.drawImage(backdrop(scene, canvas.width, canvas.height, place), 0, 0);
  for (const d of [...drawn].sort((a, b) => a.standing.y - b.standing.y)) {
    if (d.gone) continue;
    const { image, foot } = figureImage(d, place);
    const x = Math.round(d.standing.x / PIXEL);
    const y = Math.round(d.standing.y / PIXEL);
    const u = (d.standing.size * d.figure.size) / 48;
    const wide = d.figure.pose === 'fallen' ? 21 : 17;
    ctx.fillStyle = 'rgba(8,5,12,.55)';
    ctx.beginPath();
    ctx.ellipse(x, y - 1, wide * u, 3.4 * u, 0, 0, 7);
    ctx.fill();
    if (d.mark) {
      ctx.strokeStyle = MARKS[d.mark];
      ctx.lineWidth = scene.size > 44 ? 2 : 1;
      ctx.beginPath();
      ctx.ellipse(x, y - 1, (wide + 4) * u, 5 * u, 0, 0, 7);
      ctx.stroke();
      outline(ctx, image, x - foot.x, y - foot.y, MARKS[d.mark], scene.size > 44 ? 2 : 1);
    }
    ctx.drawImage(image, x - foot.x, y - foot.y);
  }
}
