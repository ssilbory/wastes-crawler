// The beasts only a Beastmaster rides, for the smooth map's marker (docs/presentation-plan.md,
// F6b): drawn as the stable's animals are, on mount-art.ts's grid, scale and ground line. Pure.
import type { MarkerFigure, MountFigure } from '../data/schemas/index.ts';
import type { Layer } from './mount-art.ts';

/** Shrinks a long animal about its feet, so its outline stays in the marker's box. */
const within = (scale: number, layers: Layer[]): Layer[] =>
  layers.map((l) => ({
    ...l,
    at: `translate(${28 * (1 - scale)} ${36 * (1 - scale)}) scale(${scale})`,
  }));

const BEAR: Layer[] = [
  { fill: '#3b2424', d: 'M20 25h7v11h-7z M31 25h7v11h-7z' },
  {
    fill: '#744a33',
    d: 'M4 21l4-7 9-4h13l7-4 1-3h4l1 3h2l2-2 3 2-1 3 3 4 4 3v5l-5 3h-7l-3 5 2 7h-9l-1-8H19l1 8H8l1-8-5-4z',
  },
  { fill: '#a16c45', d: 'M9 14l8-3h13l7-4 7 1-6 7-9 3H16z' },
  { fill: '#d9ab75', d: 'M48 13l6 3v4l-5 2-3-3z' },
  { fill: '#22141a', d: 'M44 11h2v3h-2z M52 15h4v3h-4z' },
];

const WOLF: Layer[] = [
  { fill: '#454b58', d: 'M15 23h4l-1 7 1 6h-5l-1-6z M35 24h4l-1 6 2 6h-5z' },
  {
    fill: '#7d8791',
    d: 'M9 14l-7 5-2 10 4 3 3-8 5-3 1 5-3 5v5h5v-2l3-7 4-3 8 2 3 10h5v-2l-1-7 5-6 2-3h6l6-3v-4l-5-1-4-4-1-6-4 5-3-5-2 7-6 3H15z',
  },
  { fill: '#bcc4c6', d: 'M12 14h18l7-3-4 5-19 2z M46 17l8 1-8 3-5-1-3 6-3 1 1-8z M2 27l3-6-1 9z' },
  { fill: '#201820', d: 'M45 11h3v2h-3z M53 13h3v3h-3z' },
];

const BIG_CAT: Layer[] = [
  { fill: '#8a5a2b', d: 'M17 24h5l-2 6 2 6h-7l1-6z M33 24h5l1 12h-6z' },
  {
    fill: '#d39a43',
    d: 'M10 15l-5-2-1-6 3-4-3-2-4 5 1 9 5 5 1 6-3 5v5h8v-2l2-6 6-3h12l2 11h8v-2l-2-2v-6l3-4h5l5-3v-5l-3-4V5l-4 1h-4l-4-1v5l-6 4H14z',
  },
  { fill: '#f3cf83', d: 'M13 15h18l7-4-3 6-19 2z M47 15l6 1v4l-5 2-5-1z' },
  {
    fill: '#7d4a22',
    d: 'M12 19h3v3h-3z M36 18h3v3h-3z M39 23h2v3h-2z M8 23h3v2h-3z M0 6l4-5 3 2-3 4z',
  },
  { fill: '#fff3cf', d: 'M47 21h3l-1 6z' },
  { fill: '#2a1a1a', d: 'M46 11h2v3h-2z M51 15h3v2h-3z' },
];

const DRAKE: Layer[] = [
  { fill: '#4c5530', d: 'M18 26h5l2 5 4 3v2h-9z M35 26h5l1 5 4 3v2h-8z' },
  { fill: '#c4562f', d: 'M5 26l1-6 4 3 1-7 4 3 1-5 4 4z M35 17l1-6 3 4 2-5 3 5z' },
  {
    fill: '#8d9a4e',
    d: 'M0 35l7-10 8-8 18-1 7 1 5-4h6l5 5v4l-4 2-8 1-4 4-2 0 2 5v2h-9l-1-6-1-2H18l-3 4 1 2v2H8v-3l3-4-1-3z',
  },
  { fill: '#c3c877', d: 'M12 21l5-3h17l6 1 6-4h4l3 3-9 1-6 4-6-1H19l-8 3z' },
  { fill: '#1f1c18', d: 'M47 15h3v2h-3z M46 21l10-1v1l-10 1z' },
];

export const COMPANION_ART: Record<Exclude<MarkerFigure, MountFigure>, Layer[]> = {
  bear: within(0.94, BEAR),
  wolf: within(0.92, WOLF),
  'big-cat': within(0.94, BIG_CAT),
  drake: within(0.92, DRAKE),
};
