// The open wastes behind a Chrome fight on foot: mesas under a dusty sky, with the old power line
// that still crosses them (backdrop.ts).
import { chance, sky, type Brush, type Ground } from './brush.ts';

const SKY = [
  '#3b4a63',
  '#4c5a70',
  '#66697a',
  '#87777c',
  '#a88579',
  '#c79872',
  '#deb077',
  '#ecc588',
  '#f4d49b',
];

/** A line of mesas, `tall` of the way up to the top of the sky, stepped down at each side. */
function mesas(
  brush: Brush,
  { w, horizon }: Ground,
  { tall, colors, seed }: { tall: number; colors: [string, string, string]; seed: number },
): void {
  const [face, lit, shade] = colors;
  for (let x = -20, i = seed; x < w; i++) {
    const wide = 46 + Math.floor(chance(i) * 60);
    const high = Math.round(horizon * tall * (0.55 + chance(i + 31) * 0.45));
    for (let y = 0; y < high; y++) {
      // A cliff over a slope of fallen rock.
      const spread = y < high * 0.45 ? Math.floor(y / 6) : Math.floor((y - high * 0.3) * 1.1);
      brush(face, x - spread, horizon - high + y, wide + spread * 2, 1);
    }
    brush(lit, x, horizon - high, wide, 1);
    brush(lit, x, horizon - high, 2, high * 0.45);
    for (let k = 0; k < 4; k++)
      brush(shade, x + 6 + chance(i * 5 + k) * (wide - 12), horizon - high + 3, 1, high * 0.4);
    x += wide + 10 + Math.floor(chance(i + 7) * 70);
  }
}

/** One pylon of the dead power line, its arms bare. */
function pylon(brush: Brush, x: number, top: number, foot: number): void {
  const iron = '#4a3b3a';
  for (let y = top; y < foot; y++) {
    const half = Math.round(((y - top) / (foot - top)) * 5) + 1;
    brush(iron, x - half, y, 1, 1);
    brush(iron, x + half, y, 1, 1);
    if (y % 6 === 0) brush(iron, x - half, y, half * 2, 1);
  }
  brush(iron, x - 9, top + 4, 19, 1);
  brush(iron, x - 7, top + 10, 15, 1);
}

export function wastes(brush: Brush, ground: Ground): void {
  const { w, horizon } = ground;
  brush('#f4d49b', 0, 0, w, horizon);
  sky(brush, ground, SKY);
  const sun = { x: w * 0.53, y: horizon * 0.42, r: Math.round(horizon * 0.13) };
  for (let y = -sun.r; y <= sun.r; y++) {
    const half = Math.round(Math.sqrt(sun.r * sun.r - y * y));
    brush('#fff0c4', sun.x - half, sun.y + y, half * 2, 1);
  }
  mesas(brush, ground, { tall: 0.62, colors: ['#a87a6a', '#c0917a', '#976c60'], seed: 3 });
  mesas(brush, ground, { tall: 0.36, colors: ['#855a4c', '#a57360', '#734c42'], seed: 60 });
  const top = Math.round(horizon * 0.4);
  for (let x = 34; x < w + 90; x += 90) {
    // The wires sag between pylons, and some have come down.
    if (chance(x) > 0.3)
      for (let k = 0; k < 90; k++)
        brush('#5f4b48', x - 90 + k, top + 4 + Math.round(Math.sin((k / 90) * Math.PI) * 6), 1, 1);
    pylon(brush, x, top, horizon);
  }
  // Scrub along the foot of the hills.
  brush('#6b4c3f', 0, horizon, w, 11);
  brush('#8a6450', 0, horizon, w, 1);
  for (let i = 0; i < w / 14; i++) {
    const x = chance(i + 500) * w;
    const y = horizon + 2 + chance(i + 600) * 7;
    brush('#5b5a3a', x, y - 2, 1, 3);
    brush('#6d6b45', x + 1, y - 3, 1, 4);
    brush('#5b5a3a', x + 2, y - 1, 1, 2);
  }
}
