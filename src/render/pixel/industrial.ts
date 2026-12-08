// Materials for the Chop Shop and Halvorsen Relay Station, sampled in cell-local texels.
import { MAT } from './palette.ts';
import { grid, noise, texel } from './texel.ts';

const grain = (seed: number, x: number, y: number) => (noise(seed, x, y) - 0.5) * 0.08;
const pool = (u: number, v: number, width: number, height: number) =>
  Math.max(0, 1 - ((u - 0.5) / width) ** 2 - ((v - 0.5) / height) ** 2) ** 1.5;

export function shopWall(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  const wear = noise(seed, x >> 3, y >> 3) * 0.12;
  const wash = pool(u, v + 0.33, 0.64, 0.62) * 0.29;
  const rib = x % 8;
  if (y >= 39 && y <= 44) return texel(MAT.ochre, 0.43 + wash - wear);
  if (y > 48) return texel(MAT.rust, 0.38 - wear + grain(seed, x, y));
  if (y === 12 || rib === 0) return texel(MAT.iron, 0.23 + wash);
  return texel(MAT.iron, 0.43 + wash - wear + (rib === 1 ? 0.12 : grain(seed, x, y)));
}

export function shopFloor(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  const shine = pool(u, v, 0.47, 0.54) * 0.5;
  const grit = grain(seed, x, y);
  if (x === 0 || y === 0) return texel(MAT.iron, 0.21 + shine * 0.4);
  const spill = pool(u + noise(seed, 41) * 0.22 - 0.11, v, 0.39, 0.35);
  const edge = noise(seed, x >> 2, y >> 2) * 0.32;
  if (spill > 0.25 + edge) return texel(MAT.iron, 0.18 + shine * 0.42 + grit);
  return texel(MAT.flag, 0.33 + shine + grit);
}

export function shopCeiling(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  if (x >= 20 && x <= 43 && y >= 24 && y <= 38) {
    if (x >= 23 && x <= 40 && y >= 27 && y <= 35) return texel(MAT.flame, y === 31 ? 0.96 : 0.75);
    return texel(MAT.rust, 0.67);
  }
  if (y % 31 < 3 || x === 7 || x === 56) return texel(MAT.iron, 0.24);
  return texel(MAT.ceiling, 0.29 + pool(u, v, 0.48, 0.36) * 0.4 + grain(seed, x, y));
}

export function shopDoor(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  if (x < 8 || x > 55 || y < 8) return texel(MAT.iron, 0.23);
  if (y >= 46 && y <= 53) return texel(MAT.ochre, ((x + y) >> 2) % 2 ? 0.57 : 0.23);
  return texel(MAT.rust, 0.32 + (y % 7 === 1 ? 0.2 : 0) + grain(seed, x, y));
}

export function relayWall(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  const edge = x % 32;
  if (edge < 2 || y < 5 || y > 55) return texel(MAT.iron, 0.28);
  if (y >= 44 && y <= 51 && edge >= 7 && edge <= 23 && y % 2 === 0) return texel(MAT.iron, 0.33);
  return texel(MAT.ceramic, 0.59 + (edge === 2 ? 0.12 : 0) + grain(seed, x, y));
}

export function relayFloor(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  if (x % 32 === 0 || y % 32 === 0) return texel(MAT.iron, 0.23);
  if (x % 32 === 2 && y % 32 >= 25 && y % 32 <= 28) return texel(MAT.iron, 0.27);
  const panel = noise(seed, x >> 5, y >> 5) * 0.1;
  return texel(MAT.iron, 0.48 + panel + grain(seed, x, y));
}

export function relayTray(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  if (x < 20 || x > 43) return texel(MAT.ceiling, 0.46 + grain(seed, x, y));
  if (x < 23 || x > 40 || y % 16 < 2) return texel(MAT.ceramic, 0.8);
  if (x === 27 || x === 34) return texel(MAT.ochre, 0.53);
  if (x === 29 || x === 36) return texel(MAT.steel, 0.56);
  return texel(MAT.iron, 0.25);
}

export function relayDoor(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  if (x < 8 || x > 55 || y < 8 || x === 32) return texel(MAT.iron, 0.24);
  if (y >= 26 && y <= 30 && x >= 47 && x <= 51) return texel(MAT.signal, 0.96);
  if (y >= 13 && y <= 19 && x >= 16 && x <= 47) return texel(MAT.steel, 0.44);
  return texel(MAT.ceramic, 0.61 + grain(seed, x, y));
}
