// Pixel textures for the walls of styled dungeons (src/render/style-view.ts). Each look has its
// masonry, which is also the wall round a door, and its wall: the masonry with its features. Each
// takes the texel's fractions across (u) and down (v) and the face's seed, as walls.ts does.
import { saltHeight, volume } from '../style-patterns.ts';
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

// From crown to jaw, light falls off towards the shelf.
const SKULL = [
  '  +++  ',
  ' +++++ ',
  ' ++=== ',
  ' ==-== ',
  ' ..=.. ',
  ' =.=.= ',
  '  =.=  ',
  '  -=-  ',
];

function remains(x: number, h: number, pick: number) {
  const dx = pick < 0.4 ? x + 5 : 5 - x;
  const face = SKULL[8 - h]?.[dx + 3];
  if (face && face !== ' ') {
    if (face === '.') return texel(MAT.stone, 0.04);
    return texel(MAT.chalk, face === '+' ? 0.9 : face === '=' ? 0.71 : 0.47);
  }
  if (dx >= 4 && dx <= 13) {
    if (h === 2 || (h === 3 && (dx === 4 || dx === 13))) return texel(MAT.chalk, 0.68);
    if (h === 1 || (h === 4 && dx >= 8 && dx <= 11)) return texel(MAT.chalk, 0.44);
  }
  return null;
}

/** Recessed niches with radial joints, worn sills and two rows of bones. */
export function cryptWall(u: number, v: number, seed: number): number {
  const [x, y] = [grid(u), grid(v)];
  const row = Math.floor(y / 28);
  const col = x >> 5;
  const dx = (x % 32) - 16;
  const a = Math.abs(dx);
  const h = 24 - (y % 28);
  const wear = fine(seed, x, y);
  if (row === 2) {
    if (y === 56) return texel(MAT.chalk, 0.55);
    if (y < 59) return texel(MAT.mortar, 0.32);
    return cryptMasonry(u, v, seed);
  }
  if (h <= 0 && a <= 14) {
    const chip = noise(seed, x, row, 6) < 0.12;
    return texel(MAT.chalk, (h === 0 && !chip ? 0.78 : h === -1 ? 0.48 : 0.25) + wear);
  }
  const rise = Math.max(0, h - 7);
  const radius = Math.hypot(dx, rise);
  if (h > 0 && radius < 11) {
    const pick = noise(seed, row, col, 3);
    const bone = pick < 0.8 ? remains(dx, h, pick) : null;
    return bone ?? texel(MAT.stone, 0.055 + Math.max(0, 7 - h) * 0.024 + wear);
  }
  if (h > 0 && radius < 15) {
    if (h < 7) return texel(MAT.chalk, a === 11 ? 0.3 : a === 12 ? 0.63 : 0.46);
    const segment = (Math.atan2(rise, dx) * 7) / Math.PI;
    if (segment % 1 < 0.085 || h === 7) return texel(MAT.mortar, 0.32);
    const stone = noise(seed, Math.floor(segment), row, col) * 0.12;
    const bevel = radius < 12 ? -0.22 : radius > 14 ? 0.14 : 0;
    return texel(MAT.chalk, 0.49 + stone + bevel + wear + (a < 3 ? 0.12 : 0));
  }
  return cryptMasonry(u, v, seed);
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
  const [x, y] = [grid(u), grid(v)];
  const side = Math.min(x, 63 - x);
  if (side < 5 && (y < 8 || (y >= 47 && y < 52))) {
    const rivet = side === 2 && (y === 3 || y === 49);
    return texel(MAT.iron, rivet ? 0.87 : y === 7 || y === 51 ? 0.13 : 0.42);
  }
  if (y >= 8 && side < 4) {
    const edge = x === 0 || x === 63 || x === 3 || x === 60;
    return texel(MAT.wood, edge ? 0.18 : 0.44 + (noise(seed, x, y >> 2, 6) - 0.5) * 0.1);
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
    if (Math.min(x, 63 - x) % 4 === 1) return texel(MAT.iron, y < 50 ? 0.25 : 0.56);
    if (Math.abs(x - 31.5) < 2) return texel(MAT.water, 0.4 + noise(seed, y, 0, 9) * 0.3);
    return texel(MAT.stone, 0.06);
  }
  if (d < 12 && y < 61) {
    if (y > 55) return texel(MAT.moss, 0.45 + fine(seed, x, y));
    const joint = y === 50 || (y < 50 && ((Math.atan2(50 - y, x - 31.5) * 7) / Math.PI) % 1 < 0.16);
    return texel(MAT.stone, joint ? 0.2 : d > 11 ? 0.72 : 0.48);
  }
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
  const dx = Math.min(x, 63 - x);
  const brace = dx + y;
  if (dx >= 9 && brace >= 22 && brace <= 27)
    return timber(seed, y, brace, brace === 22 || brace === 27);
  if (dx >= 9) {
    const i = (x - 8) >> 3;
    const t = ((x - 8) % 8) / 8;
    const vein = saltHeight(seed, i) * (1 - t) + saltHeight(seed, i + 1) * t;
    const d = Math.abs(vein - y);
    if (d < 1.2 + noise(seed, x, y, 39))
      return texel(MAT.chalk, 0.71 - d * 0.16 + fine(seed, x, y));
  }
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
  const col = (x % 32) - 3;
  if (ly < 3 || col < 0 || col >= 25) {
    const edge = ly === 0 || col === -3;
    return texel(MAT.wood, edge ? 0.61 : ly === 2 ? 0.13 : 0.32 + fine(seed, x, y));
  }
  const { pick, top, gilt } = volume(seed, shelf, Math.floor(col / 5) + 5 * (x >> 5));
  const side = col % 5;
  if (pick > 0.92 || ly < top || side === 0) return texel(MAT.wood, 0.065);
  if (gilt && (ly === top + 2 || ly === 18)) return texel(MAT.gold, side === 1 ? 0.85 : 0.53);
  const tone = side === 1 ? 0.54 : side === 4 ? 0.22 : 0.39;
  return texel(SPINES[Math.floor(pick * SPINES.length)] as Mat, tone + fine(seed, x, y));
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
  const dx = x - 31.5;
  const a = Math.abs(dx);
  const d = Math.hypot(dx, Math.min(0, y - 32));
  if (y >= 51 && y <= 54 && a < 17)
    return texel(MAT.stone, y === 51 ? 0.78 : y === 54 ? 0.19 : 0.44);
  if (y > 50 || d > 16) return shrineMasonry(u, v, seed);
  if (d >= 10) {
    const joint = y === 32 || (y < 32 && ((Math.atan2(32 - y, dx) * 9) / Math.PI) % 1 < 0.12);
    if (joint) return texel(MAT.mortar, 0.4);
    if (d < 11 || d > 15) return texel(MAT.ochre, d < 11 ? 0.32 : 0.75);
    const key = y < 32 && a < 3;
    return texel(MAT.stone, (key ? 0.79 : d < 12 ? 0.36 : 0.56) + fine(seed, x, y));
  }
  if (y >= 46 && a < Math.max(3, 8 - (y - 46))) return texel(MAT.iron, y === 46 ? 0.57 : 0.22);
  const coal = noise(seed, x, y, 18);
  if (y < 46 && y >= 43 && a < 6 && (y > 43 || coal > 0.36))
    return texel(MAT.flame, 0.49 + coal * 0.45);
  return texel(MAT.ochre, 0.07 + Math.max(0, 14 - Math.hypot(dx, y - 45)) * 0.028);
}
