// Pixel textures for the walls of styled dungeons (src/render/style-view.ts). Each look has its
// masonry, which is also the wall round a door, and its wall: the masonry with its features. Each
// takes the texel's fractions across (u) and down (v) and the face's seed, as walls.ts does.
import { MAT, type Mat } from './palette.ts';
import { grid, noise, texel } from './texel.ts';

const fine = (seed: number, x: number, y: number) => (noise(seed, x, y) - 0.5) * 0.08;

/** Where a texel falls in coursed blocks `rows` high and `width` wide, each course half offset. */
function block(x: number, y: number, seed: number, rows: number, width: number) {
  const row = Math.floor(y / rows);
  const shifted = x + (row % 2) * (width / 2);
  const col = Math.floor(shifted / width);
  const lx = shifted % width;
  const ly = y % rows;
  return { lx, ly, joint: lx === 0 || ly === 0, tone: noise(seed, col, row) - 0.5 };
}

/** Whitewashed blocks gone grey toward the floor. */
export function cryptMasonry(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  const b = block(x, y, seed, 16, 32);
  if (b.joint) return texel(MAT.mortar, 0.38);
  const lit = b.ly === 1 ? 0.1 : b.ly === 15 ? -0.08 : 0;
  const foot = Math.max(0, y - 44) * 0.012;
  return texel(MAT.chalk, 0.5 + b.tone * 0.14 + lit - foot + fine(seed, x, y));
}

const NICHE_ROWS = [
  [10, 24],
  [36, 50],
] as const;
const NICHE_COLS = [
  [6, 28],
  [36, 58],
] as const;

/** Two rows of burial niches, most holding a skull and long bones, the rest only dust. */
export function cryptWall(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  const row = NICHE_ROWS.findIndex(([a, b]) => y >= a && y <= b);
  const col = NICHE_COLS.findIndex(([a, b]) => x >= a && x <= b);
  if (row < 0 || col < 0) return cryptMasonry(u, v, seed);
  const [x0, x1] = NICHE_COLS[col] as readonly [number, number];
  const [y0, y1] = NICHE_ROWS[row] as readonly [number, number];
  if (y === y0) return texel(MAT.chalk, 0.74);
  if (y === y1) return texel(MAT.chalk, 0.34);
  const bones = noise(seed, row, col, 3);
  if (bones < 0.8) {
    const sx = bones < 0.4 ? x0 + 5 : x1 - 5;
    const sy = y1 - 5;
    const d = Math.hypot(x - sx, (y - sy) * 1.15);
    if (d < 3.6) return texel(MAT.chalk, y === sy - 1 && Math.abs(x - sx) === 1 ? 0.1 : 0.82);
    if (y >= y1 - 2 && x > x0 + 1 && x < x1 - 1) return texel(MAT.chalk, y === y1 - 2 ? 0.7 : 0.5);
  }
  return texel(MAT.stone, 0.08 + (y - y0) * 0.005);
}

/** Dressed blocks in tight courses under a timber wall plate. */
export function keepMasonry(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  if (y < 8) {
    if (y === 0 || y === 7) return texel(MAT.wood, 0.16);
    return texel(MAT.wood, 0.4 + (y === 1 ? 0.12 : 0) + (noise(seed, x >> 3, y, 5) - 0.5) * 0.1);
  }
  const b = block(x, y - 8, seed, 14, 24);
  if (b.joint) return texel(MAT.mortar, 0.44);
  let level = 0.56 + b.tone * 0.1 + fine(seed, x, y);
  if (b.ly === 1 || b.lx === 1) level += 0.12;
  else if (b.ly === 13 || b.lx === 23) level -= 0.1;
  return texel(MAT.stone, level);
}

/** The keep's masonry between two timber posts at the cell's corners. */
export function keepWall(u: number, v: number, seed: number): number {
  const x = grid(u);
  if (grid(v) >= 8 && (x < 4 || x > 59)) {
    const edge = x === 0 || x === 63 || x === 3 || x === 60;
    return texel(MAT.wood, edge ? 0.18 : 0.44 + (noise(seed, x, grid(v) >> 2, 6) - 0.5) * 0.1);
  }
  return keepMasonry(u, v, seed);
}

/** Small dark bricks, wet: glints along their tops, streaks down, and moss at the foot. */
export function waterMasonry(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  const foot = (y - 50) / 13;
  if (foot > 0 && noise(seed, x >> 1, y >> 1, 8) < foot) return texel(MAT.moss, 0.3 + foot * 0.2);
  const b = block(x, y, seed, 8, 16);
  if (b.joint) return texel(MAT.mortar, 0.24);
  const streak = noise(seed, x >> 1, 0, 7) < 0.14 && y < 20 + noise(seed, x >> 1, 1, 7) * 40;
  if (b.ly === 1 && b.lx > 1 && b.lx < 6) return texel(MAT.water, 0.62);
  return texel(MAT.stone, 0.38 + b.tone * 0.12 - (streak ? 0.12 : 0) + fine(seed, x, y));
}

/** The wet masonry with a culvert's arched mouth at its foot, water running out of it. */
export function waterWall(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  const d = Math.hypot(x - 31.5, Math.min(0, y - 50));
  if (d < 9 && y < 61) {
    if (Math.abs(x - 31.5) < 2) return texel(MAT.water, 0.4 + noise(seed, y, 0, 9) * 0.3);
    return texel(MAT.stone, 0.06);
  }
  if (d < 11.5 && y < 61) return texel(MAT.stone, 0.58 - (y > 50 ? 0.1 : 0));
  return waterMasonry(u, v, seed);
}

/** Rough rock: jittered facets, each shaded on its own, split by dark seams, some of it earth. */
export function mineMasonry(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  const size = 12;
  const [cx, cy] = [Math.floor(x / size), Math.floor(y / size)];
  let [d1, d2, id] = [Infinity, Infinity, 0];
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const [ax, ay] = [cx + i, cy + j];
      const px = (ax + noise(seed, ax, ay, 11)) * size;
      const py = (ay + noise(seed, ax, ay, 12)) * size;
      const d = Math.hypot(x - px, y - py);
      if (d < d1) [d2, d1, id] = [d1, d, ax * 31 + ay];
      else if (d < d2) d2 = d;
    }
  if (d2 - d1 < 1.3) return texel(MAT.stone, 0.1);
  const facet = noise(seed, id, 0, 13);
  const m: Mat = facet < 0.25 ? MAT.dirt : MAT.stone;
  return texel(m, 0.3 + facet * 0.2 - d1 * 0.012 + fine(seed, x, y));
}

/** Timber with its grain running along it, dark at its edges. */
const timber = (seed: number, along: number, across: number, edge: boolean) =>
  texel(MAT.wood, edge ? 0.16 : 0.4 + (noise(seed, across, along >> 3, 14) - 0.5) * 0.14);

/** The rock propped by two timber posts under a cap beam. */
export function mineWall(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  if (y < 6) return timber(seed, x, y, y === 0 || y === 5);
  if ((x >= 2 && x <= 8) || (x >= 55 && x <= 61))
    return timber(seed, y, x, x === 2 || x === 8 || x === 55 || x === 61);
  return mineMasonry(u, v, seed);
}

/** Wainscot: framed panels of dark wood, each field raised and lit along its top. */
export function libraryMasonry(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  const [lx, ly] = [x % 21, y % 32];
  if (lx < 3 || ly < 3) return texel(MAT.wood, 0.3 + (lx === 0 || ly === 0 ? -0.12 : 0));
  const lit = ly === 3 ? 0.14 : ly === 31 || lx === 20 ? -0.1 : 0;
  return texel(MAT.wood, 0.36 + lit + fine(seed, x, y));
}

const SPINES: Mat[] = [MAT.blood, MAT.leaf, MAT.ochre, MAT.cloth, MAT.rust, MAT.wood];
const SHELF = 21;

/** Shelves of books: spines of many colours and heights, gilt bands, and the odd gap. */
export function libraryWall(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  const shelf = Math.floor(y / SHELF);
  const ly = y % SHELF;
  if (x < 3 || x > 60 || ly < 3) return texel(MAT.wood, ly === 2 || x === 2 ? 0.52 : 0.3);
  const width = (n: number) => 2 + Math.floor(noise(seed, shelf, n, 15) * 3);
  let [from, book] = [3, 0];
  for (let w = width(0); from + w <= x; w = width(++book)) from += w;
  const pick = noise(seed, shelf, book, 16);
  const top = 4 + Math.floor(noise(seed, shelf, book, 17) * 6);
  if (pick > 0.92 || ly < top) return texel(MAT.wood, 0.07);
  if (x === from) return texel(MAT.wood, 0.1);
  if (ly === top + 2 || ly === SHELF - 3) return texel(MAT.gold, 0.62);
  return texel(SPINES[Math.floor(pick * SPINES.length)] as Mat, 0.3 + fine(seed, x, y));
}

/** Carved stone: a frieze of chevrons, smooth blocks, and a moulded plinth. */
export function shrineMasonry(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  if (y < 12) {
    if (y < 2 || y > 9) return texel(MAT.stone, y === 0 || y === 10 ? 0.66 : 0.32);
    return texel(MAT.ochre, Math.abs(((x + y * 2) % 16) - 8) < 2 ? 0.56 : 0.3);
  }
  if (y > 55) return texel(MAT.stone, y === 56 ? 0.68 : 0.36 + fine(seed, x, y));
  const b = block(x, y - 12, seed, 22, 32);
  if (b.joint) return texel(MAT.mortar, 0.5);
  return texel(MAT.stone, 0.6 + b.tone * 0.08 + (b.ly === 1 ? 0.1 : 0) + fine(seed, x, y));
}

/** The carved masonry with an arched alcove where embers glow in a bowl. */
export function shrineWall(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  const d = Math.hypot(x - 31.5, Math.min(0, y - 32));
  if (y > 52 || y < 20 || d > 12) return shrineMasonry(u, v, seed);
  if (d > 10 || y > 50) return texel(MAT.ochre, 0.6);
  if (y >= 46 && Math.abs(x - 31.5) < 6) return texel(MAT.iron, y === 46 ? 0.5 : 0.3);
  if (y >= 43 && Math.abs(x - 31.5) < 5)
    return texel(MAT.flame, 0.6 + noise(seed, x, y, 18) * 0.35);
  return texel(MAT.ochre, 0.08 + Math.max(0, y - 30) * 0.018);
}
