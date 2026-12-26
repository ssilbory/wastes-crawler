// The party's animals in the stable and the Mounts window (docs/presentation-plan.md, F7c): one
// picture to a figure in data/content/mount-rules.json, all on a 56 by 40 grid at one scale, facing
// right with their feet on y = 36. Scratches and a bandage are laid over a hurt one. Pure.
import type { MarkerFigure, MountFigure } from '../data/schemas/index.ts';
import { COMPANION_ART } from './companion-art.ts';
import type { HpLevel } from './hp-level.ts';

/** One flat shape, moved by `at`, an SVG transform. */
export interface Layer {
  fill: string;
  d: string;
  at?: string;
}

/** Worn by all but the pack beast. */
export const SADDLE: Layer[] = [
  { fill: '#442635', d: 'M20 16h16v10H20z' },
  { fill: '#ae3c32', d: 'M21 17h13v8H21z' },
  { fill: '#f6b849', d: 'M21 23h13v1H21z M26 17h2v8h-2z' },
  { fill: '#553023', d: 'M20 13h3v2h8v-2h4v5H20z' },
];
const tack = (at: string): Layer[] => SADDLE.map((l) => ({ ...l, at }));

const ELK: Layer[] = [
  { fill: '#623c31', d: 'M12 22h4v14h-6v-2h3z M32 22h3l4 14h-5v-2h2z' },
  {
    fill: '#a96639',
    d: 'M6 13l7 4 4-2h17l5-7h8l5 5-1 2h-7l-4 9-4 2h-6v10h-5v-2h2l1-8H18l-5 5-5 5H4l7-8v-8z',
  },
  { fill: '#d9934a', d: 'M13 18h21l5-9h7l2 3h-6l-3 9H14z' },
  {
    fill: '#f8d090',
    d: 'M9 16h5l2 5h-4z M44 14h6v1h-6z M39 8l-7-5V1h2v2l3 1V1h2v4l3 2 3-3V1h2v4l-3 4h-4z M47 4h4V2h2v3h-6z',
  },
  { fill: '#291d2c', d: 'M45 10h2v2h-2z M50 13h3v2h-3z' },
  ...SADDLE,
];

const GOAT: Layer[] = [
  { fill: '#806159', d: 'M18 23h3v13h-5v-2h2z M31 24h3l3 12h-5v-2h2z' },
  {
    fill: '#cbb494',
    d: 'M9 16l5 3 3-1h16l4-6h6l5 6-2 2h-3l-2 6-2-6-2 6-6 2-2 8h-4v-2h2l-1-6h-5l-1-2-7 10H8l6-9-1-7z',
  },
  {
    fill: '#f4dfb9',
    d: 'M13 20h6l-4 9-2-4z M34 19l4-5h5l3 4h-6l-2 6-2-2-2 5z M41 21l2-2-1 5z',
  },
  { fill: '#b97f4d', d: 'M37 14l-7-5h-5V7h7l7 4z M40 13l-3-6-6-2h6l5 5z' },
  { fill: '#342333', d: 'M41 15h2v2h-2z M46 17h2v2h-2z' },
  ...tack('translate(4 5) scale(.82)'),
];

/** Bristled along the back and long in the tusk, like the boar on the battlefield (animal-art.ts). */
const BOAR: Layer[] = [
  { fill: '#532f2c', d: 'M9 17l2-6 2 4 2-6 3 4 2-6 3 6 1 4z M24 13l2-5 2 4 3-5 2 5v3H24z' },
  { fill: '#533337', d: 'M14 22h4v14h-6l2-4z M32 25h4l4 11h-5z' },
  {
    fill: '#985a45',
    d: 'M6 24l-3-4 3-4h7l8-4 9 1 5-4v3l5-3 2 6 6 6 5 1v5l-6 2h-9l-4 7h-5l2-7H16l-5 7H6l3-9v-9H6z',
  },
  { fill: '#c77c4b', d: 'M11 20l7-5h13l8-3-4 8z M42 20l6 3v3h-8z' },
  { fill: '#332536', d: 'M41 19h3v2h-3z M50 23h3v3h-3z' },
  { fill: '#ffe5aa', d: 'M43 25h5l3-4V15l2 3v7l-4 4h-5z' },
  ...SADDLE,
  { fill: '#495064', d: 'M34 14l5-2 6 6-7 1-2 7-4-1z' },
  { fill: '#abc1bf', d: 'M35 14l4-2 6 6-6-3z M36 19h2v3h-2z' },
];

const OX_LEGS: Layer = { fill: '#543238', d: 'M15 22h5v14h-6z M34 24h4l4 12h-6z' };
const OX_BODY: Layer[] = [
  {
    fill: '#985b37',
    d: 'M5 16l6-4h18l5-4h6l5 5 2 6 5 6-2 3h-9l-2-3-5 4-1 7h-6v-2h2l-1-6H16l-6 8H4l6-10V15H7v12H4z',
  },
  { fill: '#c98248', d: 'M10 15l7-3h12l5-4h6l4 5-9 5-19-1-5 6z' },
];
const OX_FACE: Layer = { fill: '#3c2831', d: 'M40 16h7l3 8-8 1-3-3z M48 25h5v3h-5z' };

const AUROCHS: Layer[] = [
  OX_LEGS,
  ...OX_BODY,
  OX_FACE,
  { fill: '#fce0a9', d: 'M41 17l-7-4-2-6 5 5 7 2z M47 14l6-7-1 7-5 3z M45 18h2v2h-2z' },
  ...tack('translate(-3 -2)'),
];

const BARE_BISON: Layer[] = [
  OX_LEGS,
  ...OX_BODY,
  { fill: '#714033', d: 'M29 10l7-5h6l6 8v7l-7 5-3 6-2-5-3 2-4-6z' },
  OX_FACE,
  { fill: '#fce0a9', d: 'M41 17l-4-5h2l6 3z M45 18h2v2h-2z' },
];

/** Bundles in place of a saddle: as a mount it is never ridden. */
const BISON: Layer[] = [
  ...BARE_BISON,
  { fill: '#42565a', d: 'M11 12h18v11H11z M16 5h11v8H16z' },
  { fill: '#d8a86b', d: 'M12 14h15v6H12z M17 6h9v4h-9z' },
  { fill: '#734230', d: 'M16 12h2v10h-2z M23 11h2v11h-2z M21 5h2v6h-2z' },
];

/** Where a hurt animal shows it: the corner of its scratches, and a wrap cut to its body. */
interface Wounds {
  scratches: [number, number];
  /** The wrap's edge, its linen, the linen's folds, and the stain. */
  wrap: [string, string, string, string];
}

const WOUNDS: Record<MountFigure, Wounds> = {
  elk: {
    scratches: [34, 16],
    wrap: [
      'M14 16l3-1h3v10l-2 1h-4z',
      'M15 17l2-1h2v8l-1 1h-3z',
      'M15 19l4-1v1l-4 1z M15 23l4-1v1l-4 1z',
      'M16 20h2v2h-2z',
    ],
  },
  goat: {
    scratches: [33, 17],
    wrap: [
      'M14 19l3-1h3v8l-2 1h-4z',
      'M15 20l2-1h2v6l-1 1h-3z',
      'M15 22l4-1v1l-4 1z',
      'M16 23h2v2h-2z',
    ],
  },
  boar: {
    scratches: [7, 18],
    wrap: [
      'M15 15l5-3v17h-5z',
      'M16 16l3-2v14h-3z',
      'M16 18l3-1v1l-3 1z M16 22l3-1v1l-3 1z M16 26l3-1v1l-3 1z',
      'M17 19h2v2h-2z',
    ],
  },
  aurochs: {
    scratches: [33, 18],
    wrap: [
      'M11 12h5v16h-5z',
      'M12 13h3v14h-3z',
      'M12 16l3-1v1l-3 1z M12 20l3-1v1l-3 1z M12 24l3-1v1l-3 1z',
      'M12 21h2v2h-2z',
    ],
  },
  bison: {
    scratches: [15, 21],
    wrap: [
      'M31 8l5-3v21l-4 2-1-1z',
      'M32 9l3-2v18l-3 2z',
      'M32 12l3-1v1l-3 1z M32 16l3-1v1l-3 1z M32 20l3-1v1l-3 1z M32 24l3-1v1l-3 1z',
      'M33 17h2v2h-2z',
    ],
  },
};

const slashes = (x: number, y: number) =>
  [0, 3, 6].map((dx) => `M${x + dx} ${y}h1.5l1.5 7h-1z`).join(' ');
const scratches = ([x, y]: [number, number]): Layer[] => [
  { fill: '#3f0d17', d: slashes(x + 0.9, y) },
  { fill: '#ff4d36', d: slashes(x, y) },
];

const bandage = ([edge, linen, folds, stain]: Wounds['wrap']): Layer[] => [
  { fill: '#3a2c26', d: edge },
  { fill: '#f0e4c0', d: linen },
  { fill: '#8f7f66', d: folds },
  { fill: '#c23b32', d: stain },
];

export const MOUNT_ART: Record<MountFigure, Layer[]> = {
  elk: ELK,
  goat: GOAT,
  boar: BOAR,
  aurochs: AUROCHS,
  bison: BISON,
};

/** The animals as a rider sits them; a Beastmaster can ride a bison, which then has no bundles. */
export const RIDDEN_ART: Record<MarkerFigure, Layer[]> = {
  ...MOUNT_ART,
  ...COMPANION_ART,
  bison: BARE_BISON,
};

/** An animal as it stands now: scratched at half its hit points, bandaged too at a quarter. */
export const mountLayers = (figure: MountFigure, health: HpLevel): Layer[] => [
  ...MOUNT_ART[figure],
  ...(health === 'fine' ? [] : scratches(WOUNDS[figure].scratches)),
  ...(health === 'low' ? bandage(WOUNDS[figure].wrap) : []),
];
