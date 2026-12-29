// Drawing data for a Chrome fight on foot: the guns and blades over the fantasy fight's own people
// (figure-art.ts), their heads, and the foes who aren't people. All in the same 48 by 48 box
// standing on y = 46 and facing right.
import type { ArmsArt, FootBuild, PersonBuild } from '../../data/schemas/cwn/index.ts';
import type { MonsterFigure } from '../../data/schemas/index.ts';
import { FIELD_ART, FIELD_TRIM, type FigureArt } from '../field-art.ts';
import { ring, shift, personParts, type Part, type PersonView } from '../figure-art.ts';
import { fighterParts } from '../fighter-art.ts';
import { MAT, type Mat } from '../pixel/palette.ts';

/** A material and how bright it is. */
export type Ink = readonly [Mat, number];
/** A part in its own ink, or in the figure's: `body`, or `cut` for the lines cut into it. */
export type Inked = Part & { ink?: Ink };

export const fill = (d: string, ink?: Ink): Inked => ({ kind: 'fill', d, ...(ink ? { ink } : {}) });
export const line = (d: string, width = 2, ink?: Ink): Inked => ({
  kind: 'line',
  d,
  width,
  ...(ink ? { ink } : {}),
});
export const cut = (d: string, width = 1.6, ink?: Ink): Inked => ({
  kind: 'cut',
  d,
  width,
  ...(ink ? { ink } : {}),
});

const STEEL: Ink = [MAT.steel, 0.62];
const EDGE: Ink = [MAT.steel, 0.85];
const DARK: Ink = [MAT.iron, 0.3];
const GRIP: Ink = [MAT.wood, 0.6];

export const ARMS: Record<ArmsArt, Inked[]> = {
  none: [],
  pistol: [line('M34,23.6L43,21.2', 3.2, STEEL), line('M34.6,24L36,28', 2.6, DARK)],
  smg: [
    line('M29,25.6L42,22', 4, STEEL),
    line('M42,22L46,20.9', 2, STEEL),
    line('M36,25L37.4,31', 2.4, DARK),
  ],
  rifle: [
    line('M22,27.4L30,25', 4, DARK),
    line('M29,25.2L49,19.6', 2.6, STEEL),
    line('M35,24.4L36.6,29', 2.4, DARK),
    line('M31,21.6L36,20.2', 1.6, DARK),
  ],
  shotgun: [
    line('M23,27.4L30,25.4', 4, DARK),
    line('M29,25.4L46,20.6', 3.8, STEEL),
    line('M36,24.2L41,22.8', 5, GRIP),
  ],
  heavy: [
    line('M20,28L31,25', 6, DARK),
    line('M30,25.4L50,20', 5, STEEL),
    fill('M32,26H40L41,33H33Z', DARK),
  ],
  bow: [
    line('M36,7Q47,14 44,25Q44,36 36,42', 2.8, GRIP),
    line('M36,7L31,25L36,42', 1.2, [MAT.chalk, 0.7]),
    line('M27,25H46', 1.8, STEEL),
  ],
  knife: [line('M33,27L42,20', 3, EDGE), line('M32,24L36,28', 2, GRIP)],
  sword: [fill('M33,31L38,8L43,3L42,10L37,30Z', EDGE), line('M31,22L40,25', 2.4, GRIP)],
  spear: [line('M29,33L46,16', 2.4, GRIP), fill('M44,20L50,11L41,15Z', EDGE)],
  club: [line('M33,28L38,14', 2.6, DARK), line('M36.6,17L39.4,9', 4.4, STEEL)],
};

const HEAD = ring(24, 9, 4.2);
/** A face to go over whatever a garb puts on the head. */
export const face = (skin: Ink, hair: Ink): Inked[] => [
  fill(HEAD, skin),
  fill('M19.4,9.6Q18.6,3.6 24,3.8Q29.6,3.6 28.8,8.4L25,7L21.4,8L20.8,11Z', hair),
  cut('M26,9H27.4', 1.2, [MAT.void, 0.1]),
];
/** Armor's helmet, with its visor filled in, for a face to sit in. */
export const COLLAR = fill('M19.4,11V6H28.6V11Z');
const PALE: Ink = [MAT.sand, 0.66];
const SOCKET: Ink = [MAT.void, 0];

const HEADS: Record<PersonBuild['head'], (trim: Ink) => Inked[]> = {
  bare: (trim) => face(PALE, trim),
  visor: (trim) => [cut('M20,8H28', 2, trim)],
  mask: (trim) => [
    fill(HEAD, PALE),
    fill('M19.6,9.6H28.4L28,14H20Z', [MAT.blood, 0.55]),
    fill('M19.4,7.8Q19.6,3.6 24,3.6Q28.6,3.6 28.8,7.8Z', trim),
  ],
  hood: (trim) => [fill('M20.8,7.4H27.2V12H20.8Z', SOCKET), cut('M21.8,9.6H26.4', 1.6, trim)],
  mohawk: (trim) => [
    fill(HEAD, PALE),
    fill('M20,7L20.6,0.4L24,-1.6L29,0.6L29.4,6L26,4.8Z', trim),
    cut('M22.6,9H27.6', 1.8, [MAT.signal, 0.9]),
  ],
  tusks: (trim) => [
    fill(ring(24, 8.6, 5), [MAT.leaf, 0.55]),
    fill('M18.8,6.4L13.6,4.6L19,9.4Z', [MAT.leaf, 0.5]),
    fill('M19.4,6.4Q20,2.6 25,3Q28,3.4 28.6,5.6Z', trim),
    cut('M25.6,8H27.4', 1.4, [MAT.signal, 0.9]),
    cut('M24.6,13V10.6M27.8,13V10.6', 1.4, [MAT.chalk, 0.9]),
  ],
  dead: (trim) => [
    fill(HEAD, [MAT.moss, 0.6]),
    fill('M21,12H27V14.6H21Z', [MAT.moss, 0.45]),
    cut('M20.4,8.4H28', 2.2, trim),
  ],
};

/** A leader's shoulder plates, in place of any horns or cape (Sam's call, 2026-12-26). */
export const LEADER: readonly Inked[] = [
  fill('M12,20L14,14L20,12L25,15L30,12L35,14L36,20L29,19L24,23L19,19Z', [MAT.gold, 0.62]),
];

/** How far a figure in cover drops, and the folded legs it drops onto. */
export const DROP = 6;
const KNEEL = 'M17,33H31L38,36V46H33V40L28,40L24,46H9V42L18,39Z';
const PLATES: Inked[] = [
  fill('M12,20L14,14L20,12L25,15L30,12L35,14L36,20L29,19L24,23L19,19Z'),
  cut('M19,16L24,20L29,16'),
  cut('M20,8H28', 2),
];

/** A person in their garb, under `over` (a head, marks, and a weapon), standing or in cover. */
export function person(garb: PersonView['garb'], over: readonly Inked[], kneel: boolean): Inked[] {
  const view: PersonView = {
    kind: 'person',
    body: 'standard',
    head: 'plain',
    garb,
    held: 'fist',
    shield: false,
  };
  if (!kneel) return [...fighterParts(view), ...over];
  const upper = [...personParts(view, KNEEL), ...(garb === 'armor' ? PLATES : []), ...over];
  // The head and body drop onto the folded legs, which stay on the ground.
  return upper.map((p) => (p.d === KNEEL ? p : shift(p, 0, DROP)));
}

export const headOf = (build: PersonBuild, trim: Ink): Inked[] =>
  build.garb === 'armor' && build.head !== 'visor'
    ? [COLLAR, ...HEADS[build.head](trim)]
    : HEADS[build.head](trim);

type Shape = Exclude<FootBuild['shape'], 'person'>;

/** Beasts are drawn facing the party, on the left; everyone here faces right. */
const mirrored = (parts: Part[]): Part[] =>
  parts.map((p) => ({
    ...p,
    d: p.d
      .replace(/([MLQH])([^a-zA-Z]*)/g, (_, cmd: string, args: string) => {
        const n = args.split(/[ ,]+/).filter(Boolean).map(Number);
        return `${cmd}${n.map((v, i) => (cmd === 'H' || i % 2 === 0 ? 48 - v : v)).join(',')}`;
      })
      .replace(/a([\d.]+),([\d.]+) 0 1,0 (-?[\d.]+),0/g, (_, rx, ry, dx: string) => {
        return `a${rx},${ry} 0 1,0 ${-Number(dx)},0`;
      }),
  }));

const beast = (shape: MonsterFigure) =>
  mirrored(fighterParts({ kind: 'monster', shape, large: false }));

/** The road fight's small figures, twice the size, standing on the same line. */
function small(art: FigureArt): Inked[] {
  const twice = (d: string) => d.replace(/[\d.]+/g, (n) => String(Number(n) * 2));
  return [FIELD_ART[art], FIELD_TRIM[art] as string].map((d) => shift(fill(twice(d)), 0, 2));
}

/** What a shape is built of; the parts after `body` are its lights, in the build's trim. */
const SHAPES: Record<Shape, { body: () => Inked[]; lights: () => Inked[]; top: number }> = {
  zombie: {
    body: () => fighterParts({ kind: 'monster', shape: 'walking-dead', large: false }),
    lights: () => [fill('M26.4,12.6H32V14.6H27Z')],
    top: 6,
  },
  hound: { body: () => beast('beast'), lights: () => [cut('M37.6,21.8H40', 1.8)], top: 11 },
  'brute-beast': {
    body: () => beast('great-beast'),
    lights: () => [cut('M37,25.2H40', 2)],
    top: 10,
  },
  troll: {
    body: () => [
      fill('M15,30H33L37,42L41,46H29L25,37L21,46H9L13,41Z'),
      fill('M10,17Q14,9 25,9.6Q37,10 39,19L36,32L13,32Z'),
      line('M12,17L6,29L9,38', 5.4),
      line('M37,18L43,27L42,36', 5.4),
      fill('M25,4Q30,0.6 35,3.4Q38.4,6 37.6,11.6L33,14.4L27,12.6Q24,9 25,4Z'),
      cut('M17,18L24,22L32,18M18,26H31', 1.6),
      cut('M32,13V10.4M36,12.4V10', 1.5, [MAT.chalk, 0.9]),
      line('M5,40L4,44M9,41L10,45M40,38L39,43M44,38L45.6,42', 1.8, [MAT.chalk, 0.6]),
    ],
    lights: () => [cut('M32.6,6.6H35', 1.8)],
    top: 1,
  },
  drake: { body: () => beast('wyrm'), lights: () => [cut('M37.2,8.6H39', 1.6)], top: 3 },
  crawler: {
    body: () => small('crawler').slice(0, 1),
    lights: () => small('crawler').slice(1),
    top: 17,
  },
  flyer: {
    body: () =>
      small('drone')
        .slice(0, 1)
        .map((p) => shift(p, 0, -6)),
    lights: () =>
      small('drone')
        .slice(1)
        .map((p) => shift(p, 0, -6)),
    top: 8,
  },
  submersible: {
    body: () => small('submersible').slice(0, 1),
    lights: () => small('submersible').slice(1),
    top: 17,
  },
  robot: {
    body: () => [
      ...fighterParts({ kind: 'monster', shape: 'automaton', large: false }),
      line('M34,25L48,21', 4.4, STEEL),
    ],
    lights: () => [cut('M21.6,7.2H27', 2), fill(ring(24, 20.6, 1.6))],
    top: 2,
  },
  turret: {
    body: () => [
      fill('M20,30H28L36,46H12Z'),
      fill('M14,16H33V30H14Z'),
      line('M32,21H48', 3.6, STEEL),
      line('M32,26H44', 2.4, DARK),
      cut('M16,38H32', 1.4),
    ],
    lights: () => [fill('M27,18.6H31V22.6H27Z')],
    top: 15,
  },
  core: {
    body: () => [
      fill('M10,46V8L16,3H32L38,8V46Z'),
      fill('M4,46V22H9V46ZM39,46V22H44V46Z'),
      cut('M13,34H35M13,38H35M13,42H35', 1.4),
    ],
    lights: () => [fill(ring(24, 18, 7)), cut(ring(24, 18, 3.4), 1.8, SOCKET)],
    top: 2,
  },
  spirit: {
    body: () => fighterParts({ kind: 'monster', shape: 'spirit', large: false }),
    lights: () => [cut('M21,27.4H23.4M26.2,27.4H28.4', 2)],
    top: 2,
  },
};

/** A figure that isn't a person: its body, its lights, and how far down the box its top is. */
export function shapeOf(shape: Shape): { body: Inked[]; lights: Inked[]; top: number } {
  const s = SHAPES[shape];
  return { body: s.body(), lights: s.lights(), top: s.top };
}
