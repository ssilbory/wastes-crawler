// Sparse, whole-pixel paths above the lit frame. The browser steps through them without relighting.
import { darkness, type LightView } from '../dungeon-light.ts';
import type { Frame } from './frame.ts';
import { SURFACE } from './light-field.ts';
import { MAT } from './palette.ts';
import { noise } from './texel.ts';

export interface AmbientFrame {
  dust: string;
  faint: string;
  ripple: string;
  wake: string;
  lamps: string;
  embers: string;
}

// One step per eighth of a second. Each path is visible for 1/32 of the loop in pixel-view.css.
const STEPS = 32;
const dash = (x: number, y: number, width = 1) => `M${x} ${y}h${width}v1h-${width}Z`;

function drift(scene: Frame, light: LightView, seed: number, frames: AmbientFrame[]) {
  const { field, width, height } = scene;
  if (!field || light.source === 'sight') return;
  for (let n = 0; n < 26; n++) {
    const x0 = width * (0.1 + 0.8 * noise(seed, n, 1));
    const y0 = height * (0.26 + 0.6 * noise(seed, n, 2));
    const shift = Math.floor(noise(seed, n, 3) * STEPS);
    const slope = noise(seed, n, 4) * 14 - 7;
    frames.forEach((frame, step) => {
      const t = ((step + shift) % STEPS) / STEPS;
      const x = Math.round(x0 + slope * t + 2 * Math.sin(t * Math.PI * 2));
      const y = Math.round(y0 - t * (7 + (n % 9)));
      if (x < 0 || x >= width || y < 0 || y >= height) return;
      const i = y * width + x;
      if (!field.surface[i] || field.surface[i] === SURFACE.coals) return;
      const beam = 1 - Math.abs((2 * x) / width - 1);
      const lit =
        beam * (1 - darkness(light, scene.depth[i] as number)) + (field.intensity[i] as number);
      const glow = Math.sin(t * Math.PI) * lit;
      if (glow > 0.5) frame.dust += dash(x, y);
      else if (glow > 0.16) frame.faint += dash(x, y);
    });
  }
}

function litWater(scene: Frame, light: LightView, i: number) {
  return (
    scene.mat[i] === MAT.water &&
    scene.field?.surface[i] === SURFACE.floor &&
    darkness(light, scene.depth[i] as number) < 0.65
  );
}

/** Flatten a spreading ring in perspective and clip each arc to the exposed channel or puddle. */
function ripple(
  scene: Frame,
  light: LightView,
  water: number[],
  seed: number,
  frames: AmbientFrame[],
) {
  const { width, height } = scene;
  const count = Math.min(6, Math.ceil(water.length / 850));
  for (let n = 0; n < count; n++) {
    const at = water[Math.floor(((n + noise(seed, n, 5)) / count) * water.length)] as number;
    const cx = at % width;
    const cy = Math.floor(at / width);
    const scale = 1 / (1 + (scene.depth[at] as number));
    frames.forEach((frame, step) => {
      const age = (step + n * 13) % STEPS;
      if (age >= 14) return;
      const radius = Math.max(1, Math.round((age + 1) * scale));
      for (let dx = -radius; dx <= radius; dx++) {
        const x = cx + dx;
        if (x < 0 || x >= width) continue;
        const dy = Math.round(Math.sqrt(radius ** 2 - dx ** 2) * scale * 0.32);
        for (const y of dy === 0 ? [cy] : [cy - dy, cy + dy]) {
          if (y < 0 || y >= height) continue;
          const i = y * width + x;
          if (!litWater(scene, light, i)) continue;
          if (age < 8 && y >= cy) frame.ripple += dash(x, y);
          else frame.wake += dash(x, y);
        }
      }
    });
  }
}

/** Let a few sparks rise from exposed coals, clipped to the ochre recess above them. */
function sparks(scene: Frame, seed: number, i: number, frames: AmbientFrame[]) {
  const { width, field } = scene;
  const x0 = i % width;
  if (field?.surface[i] !== SURFACE.coals || x0 % 5 || field.surface[i - width] === SURFACE.coals)
    return;
  const y0 = Math.floor(i / width);
  const depth = scene.depth[i] as number;
  const lift = 34 / (1 + depth);
  const offset = Math.floor(noise(seed, i) * STEPS);
  frames.forEach((frame, step) => {
    const age = (step + offset) % (STEPS / 2);
    if (age >= 11) return;
    const x = x0 + Math.round(Math.sin(age * 0.6 + offset) * lift * 0.09);
    const y = y0 - 1 - Math.round((age * lift) / 11);
    if (x < 0 || x >= width || y < 0) return;
    const j = y * width + x;
    if (
      field.surface[j] === SURFACE.backdrop &&
      scene.mat[j] === MAT.ochre &&
      Math.abs((scene.depth[j] as number) - depth) < 0.3
    )
      frame.embers += dash(x, y);
  });
}

/** Trace a single connected indicator in horizontal runs, even where two lamps share a row. */
function lamp(pixels: Set<number>, start: number, width: number) {
  const pending = [start];
  let path = '';
  while (pending.length) {
    let i = pending.pop() as number;
    if (!pixels.has(i)) continue;
    while (i % width > 0 && pixels.has(i - 1)) i--;
    const first = i;
    do {
      pixels.delete(i);
      if (pixels.has(i - width)) pending.push(i - width);
      if (pixels.has(i + width)) pending.push(i + width);
      i++;
    } while (i % width && pixels.has(i));
    path += dash(first % width, Math.floor(first / width), i - first);
  }
  return path;
}

export function environment(scene: Frame, light: LightView, seed: number): AmbientFrame[] {
  const frames = Array.from({ length: STEPS }, () => ({
    dust: '',
    faint: '',
    ripple: '',
    wake: '',
    lamps: '',
    embers: '',
  }));
  drift(scene, light, seed, frames);
  const water: number[] = [];
  const signals = new Set<number>();
  for (let i = 0; i < scene.mat.length; i++) {
    if (litWater(scene, light, i)) water.push(i);
    if (scene.mat[i] === MAT.flame) sparks(scene, seed, i, frames);
    if (scene.mat[i] === MAT.signal) signals.add(i);
  }
  ripple(scene, light, water, seed, frames);
  let shift = 0;
  for (const start of signals) {
    const path = lamp(signals, start, scene.width);
    shift += 7;
    frames.forEach((frame, step) => {
      if ((step + shift) % STEPS < 6) frame.lamps += path;
    });
  }
  return frames;
}
