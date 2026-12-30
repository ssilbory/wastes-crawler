// Local lights and surface response for the first-person pixel view (presentation-plan.md, V10b).
import type { Panel } from '../dungeon-panel.ts';
import type { Frame } from './frame.ts';
import { glows, MAT, type Mat } from './palette.ts';
import { grid, noise } from './texel.ts';
import { poweredStrip } from './transit.ts';

export type Emitter = typeof MAT.strip | typeof MAT.signal | typeof MAT.flame;
export const SURFACE = { backdrop: 1, floor: 2, coals: 3 } as const;

/** Reused across the torch frames. Only exposed floor pixels receive cast shadows. */
export class LightField {
  readonly surface: Uint8Array;
  readonly source: Uint8Array;
  readonly intensity: Float32Array;

  constructor(length: number) {
    this.surface = new Uint8Array(length);
    this.source = new Uint8Array(length);
    this.intensity = new Float32Array(length);
  }

  clear(i: number) {
    this.surface[i] = 0;
    this.source[i] = 0;
    this.intensity[i] = 0;
  }

  spill(i: number, source: Emitter, amount: number) {
    if (amount <= (this.intensity[i] as number)) return;
    this.source[i] = source;
    this.intensity[i] = amount;
  }
}

/** Short, broken glints in the grain of the surface, stable across flicker frames. */
function glint(seed: number, u: number, v: number) {
  const y = grid(v);
  const x = Math.floor((grid(u) + noise(seed, y) * 6) / 7);
  return Math.max(0, noise(seed, x, y, 88) - 0.56) * 2.2;
}

/** The wall foot and lintel sit in shade. Keep raised edges and emissive materials legible. */
export function surfaceLight(
  field: LightField,
  i: number,
  panel: Panel,
  mat: Mat,
  seed: number,
  u: number,
  v: number,
): number {
  if (glows(mat)) {
    if (mat === MAT.flame && panel.surface === 'shrine-wall') field.surface[i] = SURFACE.coals;
    return 1;
  }
  const { kind, surface } = panel;
  if (kind !== 'trap') field.surface[i] = SURFACE.backdrop;
  const across = Math.abs(2 * u - 1);
  const along = Math.abs(2 * v - 1);
  if (kind === 'wall' || kind === 'door' || kind === 'dug') {
    const edge = 1 - 0.42 * along ** 5 - 0.15 * across ** 6;
    if (surface === 'bulkhead' || surface === 'utility-door') {
      if (!poweredStrip(seed)) return 0.76 * edge;
      field.spill(i, MAT.strip, (1 - across ** 2) * (1 - v) ** 2 * 0.46);
    }
    return edge;
  }
  if (kind === 'ceiling') return 0.94 - 0.35 * across ** 3;
  if (kind !== 'floor') return 1;
  field.surface[i] = SURFACE.floor;
  const edge = 1 - 0.27 * across ** 4;
  if (surface === 'tile' || surface === 'shop-floor') {
    if (surface === 'tile' && !poweredStrip(seed)) return edge * 0.68;
    const pool = Math.max(0, 1 - across ** 2 - along ** 2);
    const shine = Math.max(0, 1 - 4 * across) * glint(seed, u, v);
    field.spill(i, surface === 'tile' ? MAT.strip : MAT.flame, pool * (0.38 + shine * 0.56));
    return edge * (0.79 + 0.26 * pool);
  }
  if (surface === 'waterworks-floor' || surface === 'relay-floor') {
    const shine = glint(seed, u, v) * (1 - across ** 2);
    return edge * (0.91 + shine * (mat === MAT.water ? 1.4 : 0.39));
  }
  return edge;
}

/** Only visible emitters give off light. A nearer wall cannot catch a glow through its back. */
export function scatter(f: Frame, field: LightField) {
  const { width, height, mat, depth } = f;
  for (let i = 0; i < mat.length; i++) {
    const source = mat[i] as Mat;
    if (source !== MAT.strip && source !== MAT.signal && source !== MAT.flame) continue;
    const x = i % width;
    const y = Math.floor(i / width);
    // Skip the interiors of broad lights. Only their edges reach the surfaces around them.
    if (
      x > 0 &&
      x < width - 1 &&
      mat[i - 1] === source &&
      mat[i + 1] === source &&
      mat[i - width] === source &&
      mat[i + width] === source
    )
      continue;
    const z = depth[i] as number;
    const radius = Math.ceil((source === MAT.signal ? 23 : 38) / (1 + z * 0.65));
    for (let r = Math.max(0, y - radius); r <= Math.min(height - 1, y + radius); r++) {
      for (let c = Math.max(0, x - radius); c <= Math.min(width - 1, x + radius); c++) {
        const j = r * width + c;
        const d = ((r - y) ** 2 + (c - x) ** 2) / (radius * radius);
        if (d >= 1 || glows(mat[j] as Mat) || Math.abs((depth[j] as number) - z) > 0.72) continue;
        field.spill(j, source, (1 - Math.sqrt(d)) ** 2 * 0.74);
      }
    }
  }
}

/** Contact at the feet, tapering away from the viewer along the floor. */
export function castShadow(f: Frame, field: LightField, cx: number, feet: number, size: number) {
  const length = size * 0.19;
  const offset = (cx - f.width / 2) * 0.35;
  for (
    let y = Math.max(0, Math.floor(feet - length));
    y <= Math.min(f.height - 1, feet + size * 0.03);
    y++
  ) {
    const t = (feet - y) / length;
    const xMid = cx + t * offset;
    const radius = size * (0.3 - t * 0.12);
    for (
      let x = Math.max(0, Math.floor(xMid - radius));
      x <= Math.min(f.width - 1, xMid + radius);
      x++
    ) {
      const i = y * f.width + x;
      if (field.surface[i] !== SURFACE.floor) continue;
      const shadow =
        Math.max(0, 1 - ((x - xMid) / radius) ** 2) *
        Math.max(0, 1 - Math.abs(t) * (t < 0 ? 6 : 1));
      f.level[i] = (f.level[i] as number) * (1 - 0.78 * shadow);
      field.intensity[i] = (field.intensity[i] as number) * (1 - shadow);
    }
  }
}

/** A narrow contact shadow, broken up by crosswise bands of reflected light on water. */
export function groundFoe(f: Frame, field: LightField, cx: number, feet: number, size: number) {
  const radius = 0.28 * size;
  for (
    let y = Math.max(0, Math.floor(feet - size * 0.04));
    y <= Math.min(f.height - 1, feet + size * 0.31);
    y++
  ) {
    const dy = (y - feet) / size;
    const shift = (noise(17, y) - 0.5) * dy * size * 0.48;
    for (
      let x = Math.max(0, Math.floor(cx - radius));
      x <= Math.min(f.width - 1, cx + radius);
      x++
    ) {
      const i = y * f.width + x;
      if (field.surface[i] !== SURFACE.floor) continue;
      const contact = Math.max(0, 1 - ((x - cx) / radius) ** 4 - (dy / 0.037) ** 2);
      let level = f.level[i] as number;
      if (dy > 0.03 && f.mat[i] === MAT.water) {
        const band = noise(31, Math.floor((x + shift) / 7), y);
        const weight = Math.max(0, 1 - ((x - cx + shift) / radius) ** 2) * (1 - dy / 0.31);
        level *= 1 + weight * (band > 0.81 ? 0.9 : -0.65);
      }
      f.level[i] = level * (1 - contact * 0.73);
    }
  }
}
