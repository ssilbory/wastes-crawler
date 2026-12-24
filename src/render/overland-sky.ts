// The overland map's lit windows and weather (docs/presentation-plan.md, F6c): which show at each
// quarter, where the lights fall, and the mist's banks. Presentation only: all of it comes from the
// region, the quarter and what the party knows, with a hash for variety and never the RNG.
import type { RegionWeather } from '../data/schemas/index.ts';
import type { DayTint } from './hex-art.ts';
import { placeIcons, type HexCell } from './hex-view.ts';
import type { Point } from './map-course.ts';
import { mixHex, overlandLight } from './pixel/overland-marks.ts';
import { UNIT } from './pixel/hexgrid.ts';
import { hex } from './pixel/palette.ts';
import { noise } from './pixel/texel.ts';

export interface OverlandSky {
  /** How brightly the windows of known towns shine, 0 (unlit) to 1. */
  windows: number;
  weather: RegionWeather['kind'] | null;
}

/** Morning, day, evening, night. */
const WINDOWS = [0, 0, 0.75, 1];

export const overlandSky = (quarter: number, weather?: RegionWeather): OverlandSky => ({
  windows: WINDOWS[quarter] as number,
  weather: weather?.quarters.includes(quarter) ? weather.kind : null,
});

/** The ground before each known town's gate, in map units, where its light pools. */
export function townLights(cells: readonly HexCell[], size: number, westUp: boolean) {
  return cells.flatMap((c): (Point & { key: string })[] => {
    const town = placeIcons(c).find((i) => i.kind === 'town');
    if (!town) return [];
    const [dx, dy] = [town.dx * size, town.dy * size + 2 * UNIT];
    return [
      westUp
        ? { key: c.key, x: c.cx + dy, y: c.cy - dx }
        : { key: c.key, x: c.cx + dx, y: c.cy + dy },
    ];
  });
}

/** A soft shape on the map's pixels: how thick it is at each, 0 to 1. */
export interface Haze {
  width: number;
  height: number;
  at: Float32Array;
}

/** Pixels the mist drifts before it repeats. */
export const MIST_LOOP = 128;
/** Pixels between rows of banks, and banks to a loop of a row. */
const ROW = 19;
const BANKS = 2;
const SEED = 0xf6c;

/**
 * Low banks of mist over a map `w` by `h` map units, each a few flat streaks. They lie level on the
 * screen, so along the map's other axis when it is west-up, and run one loop past the map's far
 * edge for the drift.
 */
export function mistHaze(w: number, h: number, westUp: boolean): Haze {
  const [along, across] = [Math.ceil(w / UNIT), Math.ceil(h / UNIT)];
  const long = (westUp ? across : along) + MIST_LOOP;
  const deep = westUp ? along : across;
  const [width, height] = westUp ? [deep, long] : [long, deep];
  const haze: Haze = { width, height, at: new Float32Array(width * height) };
  const streak = (cx: number, cy: number, rx: number, ry: number) => {
    for (let y = Math.max(0, Math.ceil(cy - ry)); y <= Math.min(deep - 1, cy + ry); y++)
      for (let d = Math.ceil(cx - rx); d <= cx + rx; d++) {
        const v = 1 - ((d - cx) / rx) ** 2 - ((y - cy) / ry) ** 2;
        for (let x = ((d % MIST_LOOP) + MIST_LOOP) % MIST_LOOP; x < long; x += MIST_LOOP) {
          const i = westUp ? x * width + y : y * width + x;
          haze.at[i] = Math.max(haze.at[i] as number, v);
        }
      }
  };
  for (let row = 0; row * ROW < deep + ROW; row++)
    for (let bank = 0; bank < BANKS; bank++) {
      const vary = (n: number) => noise(SEED, row, bank, n);
      const x = (bank + (row % 2) / 2 + (vary(0) - 0.5) * 0.5) * (MIST_LOOP / BANKS);
      const y = (row + (vary(1) - 0.5) * 0.4) * ROW;
      const reach = 20 + vary(2) * 10;
      streak(x, y, reach, 2.4);
      streak(x + (vary(3) - 0.5) * 26, y - 3, reach * 0.6, 1.8);
      streak(x + (vary(4) - 0.5) * 30, y + 3, reach * 0.7, 1.8);
    }
  return haze;
}

/** A town's light on the ground about its gate. */
export function haloHaze(): Haze {
  const [side, reach] = [17, 8.5];
  const at = Float32Array.from({ length: side * side }, (_, i) =>
    Math.max(0, 1 - Math.hypot((i % side) - 8, Math.floor(i / side) - 8) / reach),
  );
  return { width: side, height: side, at };
}

export interface HazeInk {
  color: string;
  /** How much of the land the thickest of it hides, 0 to 1. */
  opacity: number;
}

/** Mist takes the hour's color and dims with it, so at night the banks don't glow. */
export function mistInk(tint?: DayTint): HazeInk {
  const { color, opacity } = tint ?? { color: '#ffffff', opacity: 0 };
  return {
    color: mixHex('#dfe6e4', color, opacity * 1.1),
    opacity: 0.4 * overlandLight(tint).bright,
  };
}

export const haloInk = (windows: number): HazeInk => ({
  color: '#ffb653',
  opacity: 0.5 * windows,
});

/** The bands pixel art shades a haze in, thickest first: from what thickness, and how opaque. */
const BANDS = [
  [0.6, 1],
  [0.25, 0.62],
  [0.02, 0.3],
] as const;
const band = (v: number) => BANDS.find(([from]) => v >= from)?.[1] ?? 0;

/** A haze in its ink as RGBA: in flat bands for pixel art, otherwise soft. */
export function hazeRGBA(haze: Haze, ink: HazeInk, bands: boolean): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(haze.at.length * 4);
  const rgb = hex(ink.color);
  haze.at.forEach((v, i) => {
    const share = bands ? band(v) : v * v * (3 - 2 * v);
    if (share > 0) out.set([...rgb, Math.round(share * ink.opacity * 255)], i * 4);
  });
  return out;
}
