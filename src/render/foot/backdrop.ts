// What stands behind a Chrome fight on foot, painted one art pixel at a time: a street at dusk
// outdoors, and a service tunnel underground. Pure: the UI supplies the brush.
import type { Column } from './foot-scene.ts';
import type { Place } from './foot-sprite.ts';

/** Fills a rectangle of art pixels. */
export type Brush = (color: string, x: number, y: number, w: number, h: number) => void;

interface Ground {
  w: number;
  h: number;
  /** Where the back wall or the shops meet the floor. */
  horizon: number;
  columns: readonly Pick<Column, 'label' | 'x0' | 'x1'>[];
}

/** A number from 0 to 1 that is always the same for the same place. */
const chance = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

const SKY = [
  '#1f2745',
  '#2b3459',
  '#4a3f66',
  '#6d4b70',
  '#985879',
  '#c46a70',
  '#ea8467',
  '#ff9d6b',
  '#fdc180',
];

function sky(brush: Brush, w: number, horizon: number): void {
  const deep = Math.round(horizon * 0.9);
  for (let y = 0; y < deep; y++) {
    const v = (y / deep) * (SKY.length - 1);
    for (let x = 0; x < w; x++) {
      const dither = ((x & 1) * 2 + ((x ^ y) & 1)) / 4 + 0.12;
      const at = Math.floor(v + (v % 1 > 0.55 ? dither : dither * 0.4));
      brush(SKY[Math.min(SKY.length - 1, at)] as string, x, y, 1, 1);
    }
  }
}

function towers(brush: Brush, w: number, horizon: number): void {
  for (let x = 0, i = 0; x < w; i++) {
    const wide = 9 + Math.floor(chance(i) * 16);
    const tall = horizon * (0.34 + chance(i + 50) * 0.36);
    brush('#7a4a68', x, horizon - tall, wide, tall);
    brush('#8d5670', x, horizon - tall, 1, tall);
    if (chance(i + 9) > 0.6) brush('#7a4a68', x + wide / 2, horizon - tall - 7, 1, 7);
    for (let k = 0; k < 5; k++)
      if (chance(i * 7 + k) > 0.55)
        brush(
          '#ffab70',
          x + 2 + Math.floor(chance(i + k * 3) * (wide - 5)),
          horizon - tall + 4 + k * 5,
          2,
          1,
        );
    x += wide + (chance(i + 3) > 0.7 ? 5 : 0);
  }
}

/** One shop: its wall, windows, and door, with a shutter or a neon sign. */
function shop(brush: Brush, x: number, wide: number, top: number, floor: number, i: number): void {
  brush('#33283f', x, top, wide, floor - top);
  brush('#4a3750', x, top, wide, 2);
  brush('#5a4058', x, top, 1, floor - top);
  brush('#251d30', x + wide - 2, top, 2, floor - top);
  for (let wx = x + 6; wx < x + wide - 9; wx += 11)
    for (let wy = top + 7; wy < floor - 24; wy += 12) {
      const lit = chance(wx * 3 + wy) > 0.8;
      brush('#1a1524', wx, wy, 6, 7);
      brush(lit ? '#e99a55' : '#41344f', wx + 1, wy + 1, 4, 5);
    }
  brush('#1c1626', x + 5, floor - 17, wide - 12, 17);
  brush('#5e4660', x + 5, floor - 18, wide - 12, 1);
  if (i % 2) {
    for (let k = 0; k < 7; k++) brush('#2c2438', x + 7, floor - 15 + k * 2, wide - 30, 1);
    return;
  }
  const neon = i % 4 ? '#53cfc4' : '#e0605a';
  brush('#14101c', x + 9, floor - 25, 24, 7);
  brush(neon, x + 11, floor - 23, 6, 1);
  brush(neon, x + 11, floor - 21, 9, 1);
  brush(neon, x + 23, floor - 23, 7, 3);
}

function street(brush: Brush, { w, horizon }: Ground): void {
  brush('#5b3f60', 0, 0, w, horizon);
  sky(brush, w, horizon);
  const sun = { x: w * 0.53, y: horizon * 0.58, r: Math.round(horizon * 0.17) };
  for (let y = -sun.r; y <= sun.r; y++) {
    const half = Math.round(Math.sqrt(sun.r * sun.r - y * y));
    if (y <= 0 || y % 3 !== 0) brush('#ffdf9a', sun.x - half, sun.y + y, half * 2, 1);
  }
  towers(brush, w, horizon);
  for (let x = -6, i = 0; x < w; i++) {
    const wide = 46 + Math.floor(chance(i + 20) * 34);
    // A gap in the shops shows the sun.
    if (x < sun.x + sun.r && x + wide > sun.x - sun.r) {
      x = Math.round(sun.x + sun.r) + 3;
      continue;
    }
    const top = horizon - Math.round(horizon * (0.42 + chance(i + 80) * 0.3));
    shop(brush, x, wide, top, horizon, i);
    x += wide + 2;
  }
  brush('#4b3f52', 0, horizon, w, 7);
  brush('#6a5466', 0, horizon, w, 1);
  for (let x = 5; x < w; x += 24) brush('#3a3042', x, horizon + 1, 1, 6);
  brush('#8a6a6c', 0, horizon + 7, w, 1);
  brush('#1d1925', 0, horizon + 8, w, 3);
}

function tunnel(brush: Brush, { w, horizon }: Ground): void {
  brush('#1b1d22', 0, 0, w, horizon);
  // Blocks, each a shade off its neighbours, darker toward the roof.
  const wall = ['#23262c', '#282b31', '#2d3036', '#32343a'];
  for (let y = horizon - 7, row = 0; y > -7; y -= 7, row++)
    for (let x = row % 2 ? -8 : 0, i = 0; x < w; x += 16, i++) {
      const shade =
        Math.max(0, 3 - Math.floor((row * 7) / 26)) - (chance(row * 41 + i) > 0.7 ? 1 : 0);
      brush(wall[Math.max(0, shade)] as string, x, y, 15, 6);
    }
  for (let x = 40, i = 0; x < w; x += 118, i++) {
    // A pillar, then a caged lamp and the light it throws on the wall.
    brush('#3a3c42', x, 0, 12, horizon);
    brush('#4a4c51', x, 0, 2, horizon);
    brush('#17181c', x + 10, 0, 2, horizon);
    const lamp = x + 62;
    const y = Math.round(horizon * 0.3);
    for (let r = 26; r > 0; r -= 4)
      for (let dy = -r; dy <= r; dy += 2) {
        const half = Math.round(Math.sqrt(r * r - dy * dy));
        const color = r > 18 ? '#3a3730' : r > 10 ? '#50483a' : '#776644';
        for (let dx = -half + ((dy >> 1) & 1) * 2; dx < half; dx += 4)
          if (y + dy >= 0 && y + dy < horizon) brush(color, lamp + dx, y + dy, 2, 1);
      }
    brush('#15161a', lamp - 5, y - 3, 10, 2);
    brush('#ffd58a', lamp - 4, y - 1, 8, 4);
    brush('#fff1c9', lamp - 2, y, 4, 2);
    if (i % 2) {
      brush('#17181c', x + 24, horizon - 22, 18, 22);
      brush('#3f4248', x + 24, horizon - 23, 18, 1);
      brush('#53cfc4', x + 38, horizon - 12, 2, 2);
    }
  }
  const pipe = Math.round(horizon * 0.62);
  brush('#59463a', 0, pipe, w, 3);
  brush('#7b6250', 0, pipe, w, 1);
  brush('#3d4a4a', 0, pipe + 6, w, 2);
  for (let x = 22; x < w; x += 58) brush('#8a6f5a', x, pipe - 1, 3, 5);
  brush('#43454a', 0, horizon, w, 2);
  brush('#101114', 0, horizon + 2, w, 9);
  for (let x = 3; x < w; x += 15) brush('#1c1e22', x, horizon + 4, 11, 5);
}

const ROAD: Record<Place, readonly string[]> = {
  street: ['#2b2632', '#302a37', '#352e3b', '#3a323f'],
  tunnel: ['#25272b', '#2a2c30', '#303135', '#35363a'],
};
const MELEE: Record<Place, string> = { street: '#5a2a2c', tunnel: '#552a2a' };

/** Paints the whole scene behind the fighters, with a mark on the ground between the range bands. */
export function paintBackdrop(brush: Brush, place: Place, ground: Ground): void {
  const { w, h, horizon, columns } = ground;
  (place === 'street' ? street : tunnel)(brush, ground);
  const top = horizon + 11;
  for (let y = top; y < h; y++)
    for (let x = 0; x < w; x++) {
      const grain = (((x + y * 2) & 3) / 4) * 0.5 + (chance(x * 13 + y * 71) > 0.94 ? 0.6 : 0);
      const shade = Math.floor(((y - top) / (h - top)) * 2.6 + grain);
      brush(ROAD[place][Math.min(3, shade)] as string, x, y, 1, 1);
    }
  const melee = columns.find((c) => c.label === 'Melee');
  if (melee)
    for (let y = top; y < h; y++)
      for (let x = melee.x0 + ((melee.x0 + y) & 1); x < melee.x1; x += 2)
        brush(MELEE[place], x, y, 1, 1);
  for (const c of columns.slice(1))
    for (let y = top + 2; y < h; y += 7) brush('#75645f', c.x0, y, 1, 4);
  for (let i = 0; i < w / 22; i++) {
    const x = chance(i + 300) * w;
    const y = top + 4 + chance(i + 400) * (h - top - 10);
    brush('#1f1b27', x, y, 3 + chance(i) * 7, 1);
    brush('#1f1b27', x + 3, y + 1, 4, 1);
  }
}

/** The backdrop as pixels, `w` by `h`. */
export function backdropPixels(place: Place, ground: Ground): Uint8ClampedArray<ArrayBuffer> {
  const { w, h } = ground;
  const rgba = new Uint8ClampedArray(w * h * 4);
  const parsed = new Map<string, [number, number, number]>();
  const brush: Brush = (color, x, y, wide, high) => {
    let rgb = parsed.get(color);
    if (!rgb) {
      const n = parseInt(color.slice(1), 16);
      rgb = [n >> 16, (n >> 8) & 255, n & 255];
      parsed.set(color, rgb);
    }
    const [x0, y0] = [Math.max(0, Math.round(x)), Math.max(0, Math.round(y))];
    const x1 = Math.min(w, Math.round(x + wide));
    const y1 = Math.min(h, Math.round(y + high));
    for (let py = y0; py < y1; py++)
      for (let px = x0; px < x1; px++) {
        const i = (py * w + px) * 4;
        rgba.set(rgb, i);
        rgba[i + 3] = 255;
      }
  };
  paintBackdrop(brush, place, ground);
  return rgba;
}
