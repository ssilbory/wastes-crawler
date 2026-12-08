// Old Transit Hub surfaces, in cell-local texels (docs/presentation-plan.md).
import { MAT } from './palette.ts';
import { grid, noise, texel } from './texel.ts';

/** The ballast in this cell still runs. Floors and walls use the same seed as its ceiling. */
export const poweredStrip = (seed: number): boolean => noise(seed, 17) >= 0.24;

export function bulkhead(u: number, v: number, seed: number): number {
  const x = grid(u);
  const y = grid(v);
  const seam = x % 32;
  const grain = (noise(seed, x, y) - 0.5) * 0.035;
  // Light washes down the wall from the ceiling. The plinth stays in shadow.
  const wash = poweredStrip(seed) ? 0.31 * (1 - v) ** 2 * (1 - Math.abs(2 * u - 1)) : 0;
  if (y >= 53 && y <= 57) {
    const stripe = ((x + y) >> 2) & 1;
    return texel(MAT.ochre, (stripe ? 0.51 : 0.17) + grain);
  }
  if (seam === 0 || y === 9 || y >= 59) return texel(MAT.iron, 0.19 + grain + wash);
  const bevel = seam === 1 || y === 10 ? 0.11 : 0;
  const rivet = (seam === 3 || seam === 28) && (y === 12 || y === 49);
  const stain = noise(seed, x >> 3, y >> 3) * 0.08;
  return texel(MAT.steel, (rivet ? 0.72 : 0.34) + grain + wash + bevel - stain);
}

export function tile(u: number, v: number, seed: number): number {
  const x = grid(u);
  const y = grid(v);
  const col = x >> 4;
  const row = y >> 4;
  const wear = noise(seed, col, row);
  const distance = ((u - 0.5) / 0.49) ** 2 + ((v - 0.5) / 0.48) ** 2;
  const pool = poweredStrip(seed) ? 0.56 * Math.max(0, 1 - distance) ** 1.5 : 0;
  if (x % 16 === 0 || y % 16 === 0) return texel(MAT.iron, 0.17 + pool * 0.55);
  const grain = (noise(seed, x, y) - 0.5) * 0.04;
  // Paint lies on the tiles, with the joints and chips still visible through it.
  if ((x >= 19 && x <= 21) || (x >= 42 && x <= 44))
    return texel(MAT.ochre, 0.45 + pool * 0.64 + grain - wear * 0.15);
  if (wear > 0.74 && (x % 16) + (y % 16) === 15) return texel(MAT.iron, 0.24 + pool * 0.7);
  return texel(MAT.ceramic, 0.23 + wear * 0.12 + pool + grain);
}

export function utilityDoor(u: number, v: number, seed: number): number {
  const x = grid(u);
  const y = grid(v);
  if (x < 8 || x > 55 || y < 8) return bulkhead(u, v, seed);
  if (x === 31 || x === 32 || y === 45) return texel(MAT.iron, 0.19);
  if (x >= 45 && x <= 48 && y >= 29 && y <= 34) return texel(MAT.strip, 0.9);
  return texel(MAT.steel, 0.39 + noise(seed, x, y) * 0.05);
}

export function conduit(u: number, v: number, seed: number): number {
  const x = grid(u);
  const y = grid(v);
  const powered = poweredStrip(seed);
  if (x >= 27 && x <= 36 && y >= 13 && y <= 50) {
    if (x >= 29 && x <= 34 && y >= 16 && y <= 47)
      return powered
        ? texel(MAT.strip, x === 31 || x === 32 ? 0.99 : 0.77)
        : texel(MAT.steel, 0.23);
    return texel(MAT.iron, powered ? 0.48 : 0.15);
  }
  if (x === 13 || x === 14 || x === 50 || x === 51) return texel(MAT.steel, powered ? 0.49 : 0.25);
  const halo = powered ? Math.max(0, 1 - Math.abs(u - 0.5) * 5 - Math.abs(v - 0.5)) : 0;
  return texel(MAT.ceiling, 0.23 + halo * 0.28 + noise(seed, x, y) * 0.045);
}
