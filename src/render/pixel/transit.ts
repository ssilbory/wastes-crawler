// Old Transit Hub surfaces, in cell-local texels (docs/presentation-plan.md).
import { MAT } from './palette.ts';
import { grid, noise, texel } from './texel.ts';

export function bulkhead(u: number, v: number, seed: number): number {
  const x = grid(u);
  const y = grid(v);
  const seam = x % 32;
  const grain = noise(seed, x, y) * 0.09;
  if (y >= 50 && y <= 55) {
    const stripe = ((x + y) >> 2) & 1;
    return texel(MAT.ochre, (stripe ? 0.65 : 0.22) + grain);
  }
  if (seam === 0 || y === 8 || y === 58) return texel(MAT.iron, 0.22 + grain);
  const rivet = (seam === 3 || seam === 28) && (y === 11 || y === 46);
  return texel(MAT.steel, (rivet ? 0.95 : 0.57) + grain);
}

export function tile(u: number, v: number, seed: number): number {
  const x = grid(u);
  const y = grid(v);
  const col = x >> 4;
  const row = y >> 4;
  const wear = noise(seed, col, row);
  if (x % 16 === 0 || y % 16 === 0) return texel(MAT.iron, 0.25);
  if (wear > 0.66 && (x % 16) + (y % 16) === 15) return texel(MAT.iron, 0.36);
  return texel(MAT.ceramic, 0.48 + wear * 0.27 + noise(seed, x, y) * 0.07);
}

export function utilityDoor(u: number, v: number, seed: number): number {
  const x = grid(u);
  const y = grid(v);
  if (x < 8 || x > 55 || y < 8) return bulkhead(u, v, seed);
  if (x === 31 || x === 32 || y === 45) return texel(MAT.iron, 0.19);
  if (x >= 45 && x <= 48 && y >= 29 && y <= 34) return texel(MAT.strip, 0.9);
  return texel(MAT.steel, 0.39 + noise(seed, x, y) * 0.09);
}

export function conduit(u: number, v: number, seed: number): number {
  const x = grid(u);
  const y = grid(v);
  if (x >= 29 && x <= 34 && y % 32 >= 6 && y % 32 <= 25) return texel(MAT.strip, 0.88);
  if (x === 13 || x === 14 || x === 50 || x === 51) return texel(MAT.steel, 0.66);
  return texel(MAT.ceiling, 0.29 + noise(seed, x, y) * 0.11);
}
