import type { GroundPlace } from '../../../data/schemas/cwn/index.ts';
import { backdropPixels } from '../../../render/foot/backdrop.ts';
import type { FootFigure } from '../../../render/foot/foot-figure.ts';
import type { FootScene, Piece, Standing } from '../../../render/foot/foot-scene.ts';
import { PIXEL } from '../../../render/foot/foot-shape.ts';
import { bakeFigure, bakePiece, type Baked } from '../../../render/foot/foot-sprite.ts';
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

/** A drawing kept for the next time it's wanted. */
function kept(key: string, bake: () => Baked): Figure {
  let drawn = figures.get(key);
  if (!drawn) {
    const baked = bake();
    drawn = { image: sheet(baked.rgba, baked.width, baked.height), foot: baked.foot };
    // Every pose and weapon of a long fight adds to it.
    if (figures.size > 300) figures.clear();
    figures.set(key, drawn);
  }
  return drawn;
}

function figureImage(d: Drawn, place: GroundPlace): Figure {
  const { figure, standing, struck } = d;
  const flip = standing.side === 'enemy';
  const key = JSON.stringify([figure, standing.size, flip, struck, place]);
  return kept(key, () => bakeFigure(figure, standing.size, { flip, struck, place }, rasterize));
}

/** A piece of cover over whoever is behind it, with a line around it when it's picked. */
function drawPiece(
  ctx: CanvasRenderingContext2D,
  { art, size, ...at }: Piece,
  { flip, place, picked }: { flip: boolean; place: GroundPlace; picked: boolean },
) {
  const { image, foot } = kept(JSON.stringify([art, size, flip, place]), () =>
    bakePiece(art, size, { flip, place }, rasterize),
  );
  const x = Math.round(at.x / PIXEL);
  const y = Math.round(at.y / PIXEL);
  ctx.fillStyle = 'rgba(8,5,12,.55)';
  ctx.fillRect(x - Math.round(image.width * 0.46), y - 1, Math.round(image.width * 0.92), 2);
  if (picked) outline(ctx, image, x - foot.x, y - foot.y, MARKS.acting, size > 44 ? 2 : 1);
  ctx.drawImage(image, x - foot.x, y - foot.y);
}

/** Someone with their shadow, and a ring and an outline if they act or are aimed at. */
function drawFigure(ctx: CanvasRenderingContext2D, d: Drawn, place: GroundPlace, thick: number) {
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
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.ellipse(x, y - 1, (wide + 4) * u, 5 * u, 0, 0, 7);
    ctx.stroke();
    outline(ctx, image, x - foot.x, y - foot.y, MARKS[d.mark], thick);
  }
  ctx.drawImage(image, x - foot.x, y - foot.y);
}

function backdrop(scene: FootScene, w: number, h: number, place: GroundPlace): HTMLCanvasElement {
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

/**
 * Draws the ground, the cover on it, and everyone in the fight, the farthest first and each piece
 * over whoever is behind it. `picked` is the free spot picked.
 */
export function paintScene(
  canvas: HTMLCanvasElement,
  scene: FootScene,
  place: GroundPlace,
  drawn: readonly Drawn[],
  picked: string | null,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx || canvas.width === 0 || canvas.height === 0) return;
  ctx.drawImage(backdrop(scene, canvas.width, canvas.height, place), 0, 0);
  const people = drawn.map((d) => ({
    y: d.standing.piece?.y ?? d.standing.y,
    draw: () => {
      if (!d.gone) drawFigure(ctx, d, place, scene.size > 44 ? 2 : 1);
      const { piece, side } = d.standing;
      if (piece) drawPiece(ctx, piece, { flip: side === 'enemy', place, picked: false });
    },
  }));
  const free = scene.free.map(({ piece, side, spot }) => ({
    y: piece.y,
    draw: () => drawPiece(ctx, piece, { flip: side === 'enemy', place, picked: spot === picked }),
  }));
  for (const { draw } of [...free, ...people].sort((a, b) => a.y - b.y)) draw();
}
