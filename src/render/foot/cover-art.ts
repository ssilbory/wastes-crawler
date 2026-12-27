// The cover drawn on the ground of a Chrome fight on foot (data/content/chrome/fight-grounds.json):
// a named piece each, standing on y = 0 with the crew's side on the left. Each is a little taller
// or shorter than a figure's waist, in the same units as a figure's 48.
import type { CoverArt } from '../../data/schemas/cwn/index.ts';
import { CHASE_ART } from '../chase-art.ts';
import { MAT } from '../pixel/palette.ts';
import { cut, fill, line, type Ink, type Inked } from './foot-art.ts';

export interface PieceArt {
  parts: Inked[];
  body: Ink;
  cut: Ink;
  /** What it takes up, from the middle of its foot. */
  units: { w: number; h: number; x: number; y: number };
  /** Against a figure's size. */
  size: number;
  /** Where whoever is behind it stands, from its middle. */
  at: number;
}

const DARK: Ink = [MAT.void, 0.05];
const RUST: Ink = [MAT.rust, 0.6];
const HAZARD: Ink = [MAT.ochre, 0.7];
const IRON: Ink = [MAT.iron, 0.2];

const wheel = (x: number) => fill(`M${x},-6a7,7 0 1,0 14,0a7,7 0 1,0 -14,0`, IRON);
const tire = (x: number, y: number) =>
  fill(`M${x},${y}h16q3,0 3,-3.4t-3,-3.4h-16q-3,0 -3,3.4t3,3.4Z`, [MAT.iron, 0.34]);
const tread = (x: number, y: number) =>
  cut(
    `M${x + 1},${y - 1.6}V${y - 5}M${x + 6},${y - 1.6}V${y - 5}M${x + 11},${y - 1.6}V${y - 5}`,
    1.4,
  );
const drum = (x: number, tilt: number, ink: Ink): Inked[] => [
  fill(`M${x},0V${-24 + tilt}Q${x + 8},${-27 + tilt} ${x + 16},${-24 + tilt}V0Z`, ink),
  cut(`M${x},${-17 + tilt}H${x + 16}M${x},-8H${x + 16}`, 1.4),
  fill(
    `M${x + 2},${-24 + tilt}Q${x + 8},${-26 + tilt} ${x + 14},${-24 + tilt}L${x + 8},${-22.6 + tilt}Z`,
    DARK,
  ),
];
/** The open end of a pipe, its middle at x, y. */
const pipe = (x: number, y: number) => [
  fill(`M${x - 8},${y}a8,8 0 1,0 16,0a8,8 0 1,0 -16,0`),
  fill(`M${x - 5},${y}a5,5 0 1,0 10,0a5,5 0 1,0 -10,0`, DARK),
];

export const PIECES: Record<CoverArt, PieceArt> = {
  // The road fights' own car, burnt out: no glass, and rust through the doors.
  car: {
    ...{ size: 1.08, at: 22, units: { w: 80, h: 36, x: -40, y: -34 } },
    ...{ body: [MAT.steel, 0.42], cut: [MAT.iron, 0.12] },
    parts: [
      fill('M-26,-10H28V-1H-26Z', DARK),
      fill(CHASE_ART.car.body),
      wheel(-26),
      wheel(14),
      cut('M-22,-6H-16M18,-6H24', 3, [MAT.iron, 0.6]),
      fill(CHASE_ART.car.glass, DARK),
      fill('M-33,-16L-20,-19L-14,-13L-24,-9L-34,-10Z M5,-20L16,-19L12,-11H2Z', RUST),
      cut('M-1,-29V-9M-1,-9H12M-13,-20L-14,-9', 1),
      cut('M25,-15L30,-12M27,-18L24,-13', 1),
      fill('M32,-17H36V-13H32Z', DARK),
    ],
  },
  wall: {
    ...{ size: 0.92, at: 0, units: { w: 64, h: 32, x: -32, y: -30 } },
    ...{ body: [MAT.stone, 0.56], cut: [MAT.stone, 0.24] },
    parts: [
      line('M-20,-23V-29M-15,-22L-14,-28M15,-20V-27', 1.2, RUST),
      fill('M-30,0V-21L-24,-23L-18,-20L-10,-23L8,-23L12,-19L18,-20L22,-15L28,-14L30,0Z'),
      fill('M-31,1V-4H31V1Z', [MAT.stone, 0.42]),
      cut('M-8,-22L-10,-14L-5,-10L-8,-5M14,-19L17,-12L13,-7', 1),
      cut('M-26,-12H-14M20,-9H27M-3,-17H9', 1),
      fill('M2,-14H4V-12H2ZM7,-10H9V-8H7ZM-20,-9H-18V-7H-20Z', DARK),
    ],
  },
  crates: {
    ...{ size: 0.95, at: 0, units: { w: 56, h: 26, x: -28, y: -24 } },
    ...{ body: [MAT.wood, 0.62], cut: [MAT.wood, 0.22] },
    parts: [
      fill('M-25,0V-15H-4V0Z'),
      cut('M-25,-12H-4M-25,-3H-4M-22,-12L-7,-3M-20,-15V0M-9,-15V0', 1.2),
      fill('M-3,0V-21H23V0Z'),
      cut('M-3,-17H23M-3,-4H23M1,-17L19,-4M2,-21V0M18,-21V0', 1.3),
      fill('M7,-13H14V-8H7Z', [MAT.chalk, 0.6]),
    ],
  },
  barrier: {
    ...{ size: 0.95, at: 0, units: { w: 60, h: 26, x: -30, y: -24 } },
    ...{ body: [MAT.steel, 0.6], cut: [MAT.iron, 0.2] },
    parts: [
      line('M-26,0V-21M-9,0V-21M9,0V-21M26,0V-21', 2.6),
      line('M-27,-21H27', 3),
      line('M-27,-11H27', 2.4),
      line('M-27,-3H27', 1.6),
      fill('M-17,-18H1V-6H-17Z', HAZARD),
      cut('M-15,-7L-8,-17M-9,-7L-2,-17', 2.6, [MAT.iron, 0.15]),
    ],
  },
  rocks: {
    ...{ size: 0.95, at: 0, units: { w: 66, h: 32, x: -33, y: -30 } },
    ...{ body: [MAT.stone, 0.5], cut: [MAT.stone, 0.2] },
    parts: [
      fill('M-8,0L-6,-19L2,-28L13,-27L21,-17L25,0Z'),
      fill('M2,-28L13,-27L10,-19L1,-17Z', [MAT.stone, 0.66]),
      fill('M-31,0L-29,-14L-20,-22L-8,-20L1,-10L3,0Z', [MAT.stone, 0.44]),
      fill('M-20,-22L-8,-20L-11,-14L-22,-14Z', [MAT.stone, 0.6]),
      fill('M17,0L20,-8L27,-9L32,0Z', [MAT.stone, 0.4]),
      cut('M-22,-14L-20,-5M-11,-14L-6,-6M10,-19L15,-8M1,-17L4,-12', 1),
    ],
  },
  tires: {
    ...{ size: 0.95, at: 0, units: { w: 56, h: 26, x: -28, y: -24 } },
    ...{ body: [MAT.iron, 0.34], cut: [MAT.iron, 0.12] },
    parts: [
      ...[0, -7, -14].flatMap((y) => [tire(-20, y), tread(-20, y)]),
      ...[0, -7].flatMap((y) => [tire(3, y), tread(3, y)]),
      fill('M-17,-21.4Q-12,-22.6 -7,-21.4Q-12,-19.6 -17,-21.4Z', DARK),
      fill('M6,-14.4Q11,-15.6 16,-14.4Q11,-12.6 6,-14.4Z', DARK),
    ],
  },
  scrap: {
    ...{ size: 0.95, at: 0, units: { w: 62, h: 28, x: -31, y: -26 } },
    ...{ body: [MAT.rust, 0.5], cut: [MAT.iron, 0.12] },
    parts: [
      line('M-14,-14L-20,-24M12,-16L19,-24', 1.8, [MAT.steel, 0.6]),
      fill('M-30,0L-25,-9L-15,-12L-8,-19L5,-20L12,-15L22,-12L30,0Z'),
      fill('M-23,-2L-17,-15L-3,-12L-8,-1Z', [MAT.steel, 0.52]),
      fill('M4,-1L6,-14L21,-11L18,0Z', [MAT.ochre, 0.55]),
      fill('M-7,-5a5,5 0 1,0 10,0a5,5 0 1,0 -10,0', IRON),
      cut('M-4,-5H0', 2, [MAT.iron, 0.6]),
      cut('M-19,-10L-7,-7M9,-10L17,-8M-4,-17L4,-16', 1),
    ],
  },
  pillar: {
    ...{ size: 0.95, at: 0, units: { w: 66, h: 30, x: -33, y: -28 } },
    ...{ body: [MAT.ceiling, 0.54], cut: [MAT.ceiling, 0.22] },
    parts: [
      line('M26,-17L32,-20M26,-12L33,-12M25,-7L31,-4', 1.2, RUST),
      fill('M-31,0V-22H-19V0Z', [MAT.ceiling, 0.64]),
      fill('M-19,-1V-20H20L26,-15L22,-10L27,-4L24,-1Z'),
      fill('M-27,0L-24,-4H-12L-10,0ZM10,0L14,-4L22,-3L24,0Z', [MAT.ceiling, 0.44]),
      cut('M-19,-14H21M-19,-7H22', 1),
      cut('M-3,-20L-6,-13L-1,-8L-4,-1', 1.2),
    ],
  },
  generator: {
    ...{ size: 1, at: 12, units: { w: 60, h: 34, x: -30, y: -32 } },
    ...{ body: [MAT.moss, 0.5], cut: [MAT.iron, 0.12] },
    parts: [
      line('M-22,-23V-30M-16,-23V-27', 2.8, IRON),
      fill('M-28,-3V-23H27V-3Z'),
      fill('M-29,0V-4H28V0Z', IRON),
      fill('M-25,-20H-6V-7H-25Z', DARK),
      cut('M-24,-17H-7M-24,-13.6H-7M-24,-10.2H-7', 1.2, [MAT.iron, 0.55]),
      fill('M0,-20H12V-12H0Z', [MAT.steel, 0.6]),
      fill('M2,-18H5V-15H2Z', [MAT.strip, 0.8]),
      fill('M7,-18H10V-15H7Z', [MAT.signal, 0.7]),
      fill('M15,-19H25V-7H15Z', HAZARD),
      cut('M16,-8L21,-18M20,-8L25,-18', 1.8, [MAT.iron, 0.15]),
    ],
  },
  drums: {
    ...{ size: 0.95, at: 0, units: { w: 54, h: 28, x: -27, y: -26 } },
    ...{ body: [MAT.rust, 0.6], cut: [MAT.iron, 0.12] },
    parts: [
      ...drum(-8, 0, [MAT.water, 0.5]),
      ...drum(-25, 3, [MAT.rust, 0.6]),
      ...drum(9, 4, [MAT.ochre, 0.55]),
      fill('M-3,-15H3V-10H-3Z', [MAT.chalk, 0.6]),
    ],
  },
  pipes: {
    ...{ size: 0.92, at: 0, units: { w: 60, h: 28, x: -30, y: -26 } },
    ...{ body: [MAT.steel, 0.56], cut: [MAT.iron, 0.2] },
    parts: [
      ...[-19, -1, 17].flatMap((x) => pipe(x, -8)),
      ...[-10, 8].flatMap((x) => pipe(x, -18)),
      fill('M-29,0L-26,-7L-23,0ZM23,0L26,-7L29,0Z', [MAT.wood, 0.5]),
    ],
  },
};

const across = (art: CoverArt, size: number, of: number) => (of * PIECES[art].size * size) / 48;

/** A piece's width and height in art pixels, at `size` of them to 48 units. */
export const pieceWidth = (art: CoverArt, size: number): number =>
  across(art, size, PIECES[art].units.w);
export const pieceHeight = (art: CoverArt, size: number): number =>
  across(art, size, -PIECES[art].units.y);
