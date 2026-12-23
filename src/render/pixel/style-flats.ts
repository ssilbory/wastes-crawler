// Pixel textures for the floors and ceilings of styled dungeons (src/render/style-view.ts). They
// are laid world-aligned (frame.ts turns them with the view), from the far edge (v = 0) to the near.
import { flag } from './floors.ts';
import { MAT } from './palette.ts';
import { mineMasonry } from './style-walls.ts';
import { grid, levelOf, matOf, noise, texel } from './texel.ts';

const fine = (seed: number, x: number, y: number) => (noise(seed, x, y) - 0.5) * 0.08;

/** Paired slabs. A shallow sprig is still visible where the stone has not worn smooth. */
export function cryptFloor(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  const lx = x % 32;
  const dx = Math.abs(lx - 16);
  if (lx === 0 || y === 0) return texel(MAT.mortar, 0.24);
  const worn = noise(seed, x >> 1, y >> 1, 23);
  const edge = Math.min(lx - 4, 28 - lx, y - 4, 59 - y);
  if (edge === 0 && worn > 0.09) return texel(MAT.stone, 0.23);
  if (worn < 0.015) return texel(MAT.chalk, 0.61);
  const tone = 0.46 + (noise(seed, x >> 5, 0, 24) - 0.5) * 0.12 + fine(seed, x, y);
  if (edge === 1 || lx === 1) return texel(MAT.stone, tone + 0.08);
  if (y >= 13 && y <= 49 && worn > 0.18) {
    const leaf = ((y - 13) % 9) + dx;
    if (dx === 0 || (dx <= 7 && (leaf === 8 || leaf === 9))) return texel(MAT.stone, tone - 0.105);
  }
  return texel(MAT.stone, tone);
}

/** Raised diagonal ribs, with a recessed boss at the crossing. */
export function cryptCeiling(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  const radius = Math.hypot(x - 31.5, y - 31.5);
  if (radius < 6) return texel(MAT.chalk, radius < 3 ? 0.33 : radius < 5 ? 0.7 : 0.23);
  const rib = Math.min(Math.abs(x - y), Math.abs(x + y - 63));
  if (rib <= 4) {
    if (Math.floor(radius) % 11 === 0) return texel(MAT.stone, 0.21);
    return texel(MAT.stone, rib === 0 ? 0.76 : rib < 3 ? 0.57 : 0.24);
  }
  return texel(MAT.ceiling, 0.39 - rib * 0.005 + fine(seed, x, y));
}

/** Floorboards running the length of the cell, butt-jointed and nailed. */
export function keepFloor(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  const board = x >> 3;
  if (x % 8 === 0) return texel(MAT.wood, 0.1);
  const joint = Math.floor(noise(seed, board, 0, 25) * 64);
  if (y === joint) return texel(MAT.wood, 0.12);
  if (y === (joint + 2) % 64 && (x % 8 === 2 || x % 8 === 6)) return texel(MAT.iron, 0.6);
  const tone = (noise(seed, board, 1, 25) - 0.5) * 0.12;
  return texel(MAT.wood, 0.36 + tone + (noise(seed, x, y >> 2, 26) - 0.5) * 0.1);
}

/** Two heavy joists running the length of the cell, plaster between. */
export function keepCeiling(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  const lx = x % 32;
  if (lx >= 10 && lx <= 21) {
    const strap = (y % 32) - 12;
    if (strap >= 0 && strap <= 6) {
      const stud = (lx === 13 || lx === 18) && strap === 3;
      return texel(MAT.iron, stud ? 0.98 : strap === 0 ? 0.73 : strap === 6 ? 0.13 : 0.41);
    }
    const bevel = lx === 11 ? 0.18 : lx >= 20 || lx === 10 ? -0.22 : 0;
    return texel(MAT.wood, 0.46 + bevel + (noise(seed, x, y >> 3, 27) - 0.5) * 0.17);
  }
  const shadow = lx === 9 || lx === 22;
  return texel(MAT.ceiling, (shadow ? 0.18 : 0.4) + fine(seed, x, y));
}

/** Wet flags either side of a water channel down the cell, between lit curbs. */
export function waterFloor(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  if (x >= 27 && x <= 36) {
    const ripple = (y + Math.floor(noise(seed, x >> 2, 0, 28) * 6)) % 6 === 0;
    return texel(MAT.water, ripple ? 0.6 : 0.32);
  }
  if (x >= 23 && x <= 40) {
    const lip = Math.min(x, 63 - x) - 23;
    const wear = noise(seed, x >> 1, y >> 1, 29);
    if (y % 16 === 0 || (lip === 2 && wear < 0.14)) return texel(MAT.stone, 0.19);
    if (lip === 3 && wear < 0.55) return texel(MAT.moss, 0.4);
    return texel(MAT.stone, [0.36, 0.55, 0.77, 0.2][lip] as number);
  }
  const t = flag(u, v, seed);
  const [px, py] = [noise(seed, 40) < 0.5 ? 10 : 53, 14 + noise(seed, 41) * 36];
  const puddle = Math.hypot(x - px, (y - py) * 0.7) < 4 + noise(seed, 42) * 4;
  if (puddle && noise(seed, 43) < 0.6) return texel(MAT.water, levelOf(t) * 0.7);
  return texel(matOf(t), levelOf(t) * 0.82);
}

/** A brick barrel vault, damp and dark, with moss where water seeps through. */
export function waterCeiling(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  const row = y >> 3;
  const lx = (x + (row % 2) * 8) % 16;
  if (lx === 0 || y % 8 === 0) return texel(MAT.mortar, 0.2);
  if (noise(seed, x >> 2, y >> 2, 30) < 0.08) return texel(MAT.moss, 0.3);
  return texel(MAT.ceiling, 0.34 + (noise(seed, lx, row, 31) - 0.5) * 0.1 + fine(seed, x, y));
}

/** Trodden earth with pebbles, and two cart ruts down the cell. */
export function mineFloor(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  const rut = Math.abs(Math.min(x, 63 - x) - 20);
  const wear = noise(seed, x, y >> 1, 32);
  if (rut <= 2) return texel(MAT.dirt, 0.08 + rut * 0.048 + wear * 0.05);
  if (rut <= 4 && wear > 0.18) return texel(MAT.dirt, 0.42 + wear * 0.13);
  if (noise(seed, x >> 1, y >> 1, 33) < 0.04) return texel(MAT.stone, 0.5);
  return texel(MAT.dirt, 0.32 + (noise(seed, x >> 2, y >> 2, 34) - 0.5) * 0.12 + fine(seed, x, y));
}

/** Rough rock overhead, held up by a timber cap across the middle of the cell. */
export function mineCeiling(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  if (y >= 26 && y <= 37) {
    const edge = y === 26 || y === 37;
    return texel(MAT.wood, edge ? 0.14 : 0.4 + (noise(seed, x >> 3, y, 35) - 0.5) * 0.12);
  }
  return mineMasonry(u, v, seed);
}

/** Boards under a long carpet runner with a gilt border. */
export function libraryFloor(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  if (x < 18 || x > 45) return keepFloor(u, v, seed);
  const edge = Math.min(x, 63 - x) - 18;
  const wear = noise(seed, x >> 1, y >> 1, 36);
  if (edge === 0) return texel(MAT.blood, 0.12);
  if (edge < 5) {
    const stitch = edge === 1 || edge === 4 || (edge === 2 ? y % 6 === 2 : y % 6 === 3);
    if (stitch && wear > 0.13) return texel(MAT.ochre, 0.42 + wear * 0.21);
  }
  const diamond = Math.abs(x - 31.5) + Math.abs((y % 16) - 7.5);
  const woven = (diamond === 7 || diamond === 4) && wear > 0.22;
  const thread = (x + y) % 2 === 0 ? 0.025 : -0.025;
  return texel(MAT.blood, (woven ? 0.47 : 0.28) + thread + fine(seed, x, y));
}

/** Coffered timber: deep square coffers between lit ribs. */
export function libraryCeiling(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  const [lx, ly] = [x % 32, y % 32];
  if (lx < 4 || ly < 4) return texel(MAT.wood, lx === 3 || ly === 3 ? 0.2 : 0.42);
  const edge = lx < 7 || ly < 7 || lx > 28 || ly > 28;
  return texel(MAT.wood, (edge ? 0.28 : 0.16) + fine(seed, x, y));
}

/** Square tiles in two stones, checkered. */
export function shrineFloor(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  if (x % 16 === 0 || y % 16 === 0) return texel(MAT.mortar, 0.3);
  const dark = ((x >> 4) + (y >> 4)) % 2 === 1;
  return dark ? texel(MAT.sand, 0.3 + fine(seed, x, y)) : texel(MAT.stone, 0.56 + fine(seed, x, y));
}

/** A carved coffer: stepped squares round a gilt rosette. */
export function shrineCeiling(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  const ring = Math.max(Math.abs(x - 31.5), Math.abs(y - 31.5));
  if (ring < 4) return texel(MAT.gold, 0.55);
  if (ring > 29 || (ring > 19 && ring < 22)) return texel(MAT.ochre, 0.5);
  return texel(MAT.stone, 0.42 - (ring < 20 ? 0.1 : 0) + fine(seed, x, y));
}
