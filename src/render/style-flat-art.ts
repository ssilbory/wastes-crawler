// The smooth-shapes view's floors and ceilings for styled dungeons (style-view.ts), laid in a quad
// turned to the world (`turned`), so a channel or a runner keeps its way as the party turns.
import { hash01, inQuad, inset, line, shape, type Quad } from './dungeon-quad.ts';
import { grain, NO_RELIEF, relief, type Stone } from './dungeon-relief.ts';
import type { DungeonViewStyle } from '../data/schemas/index.ts';
import { ironwork } from './style-fixtures.ts';
import { face, rock, TIMBER, type Art } from './style-art.ts';

/**
 * The quad with its corners turned a quarter `turn`s, so (u, v) in it follows the world as the
 * pixel view's world-aligned textures do (frame.ts).
 */
export const turned = (q: Quad, turn: number): Quad =>
  [0, 1, 2, 3].map((i) => q[(i - turn + 4) % 4]) as Quad;

const plain = (lines: string[], patches: string[] = []): Art['detail'] => ({
  lines: lines.join(''),
  patches: patches.join(''),
  relief: NO_RELIEF,
});

/** A stone laid in a quad turned `turn` quarters, as the same stone in the unturned quad. */
function unturned(s: Stone, turn: number): Stone {
  const { u0, u1, v0, v1 } = s;
  switch (turn % 4) {
    case 1:
      return { ...s, u0: v0, u1: v1, v0: 1 - u1, v1: 1 - u0 };
    case 2:
      return { ...s, u0: 1 - u1, u1: 1 - u0, v0: 1 - v1, v1: 1 - v0 };
    case 3:
      return { ...s, u0: 1 - v1, u1: 1 - v0, v0: u0, v1: u1 };
    default:
      return s;
  }
}

/** Two long grave slabs with incised borders, lit along the edge nearest the viewer. */
function cryptFloor(q: Quad, key: string, turn = 0): Art {
  const slabs: Stone[] = [0, 0.5].map((u0, i) => ({
    u0,
    u1: u0 + 0.5,
    v0: 0,
    v1: 1,
    key: `${key}:slab${i}`,
  }));
  const lines = [
    line(q, 0.5, 0, 0.5, 1),
    line(q, 0, 0, 1, 0),
    shape(inset(q, 0.06, 0.44, 0.06, 0.94)),
    shape(inset(q, 0.56, 0.94, 0.06, 0.94)),
  ];
  const leaves: string[] = [];
  for (const slab of slabs) {
    const u = slab.u0 + 0.25;
    leaves.push(shape(inset(q, u - 0.006, u + 0.006, 0.2, 0.77)));
    for (let i = 0; i < 4; i++) {
      const v = (21 + i * 9) / 64;
      for (const side of [-1, 1]) {
        if (hash01(slab.key + ':leaf' + i + ':' + side) < 0.18) continue;
        const tip = u + side * 0.11;
        leaves.push(
          shape([
            inQuad(q, u, v),
            inQuad(q, tip, v - 0.11),
            inQuad(q, tip, v - 0.08),
            inQuad(q, u, v + 0.03),
          ]),
        );
      }
    }
  }
  return {
    detail: {
      lines: lines.join(''),
      patches: leaves.join(''),
      relief: relief(
        turned(q, (4 - (turn % 4)) % 4),
        slabs.map((s) => unturned(s, turn)),
        { lit: 'near', grime: false, cracks: false },
      ),
    },
  };
}

/** A ribbed vault: two ribs crossing corner to corner, a boss where they meet. */
const cryptCeiling = (q: Quad): Art => ({
  detail: {
    lines: line(q, 0, 0, 1, 1) + line(q, 1, 0, 0, 1) + shape(inset(q, 0.41, 0.59, 0.41, 0.59)),
    patches: shape(inset(q, 0.46, 0.54, 0.46, 0.54)),
    relief: {
      ...NO_RELIEF,
      bevels:
        [q, turned(q, 1)]
          .map((r) => shape([r[0], inQuad(r, 0.06, 0), r[2], inQuad(r, 0.94, 1)]))
          .join('') + shape(inset(q, 0.41, 0.59, 0.41, 0.59)),
    },
  },
});

/** Boards running the length of the cell, butt-jointed, one now and then darker. */
function boards(q: Quad, key: string, from = 0, to = 5) {
  const planks: Stone[] = [];
  const lines: string[] = [];
  const dark: string[] = [];
  for (let i = from; i < to; i++) {
    const [u0, u1] = [i / 5, (i + 1) / 5];
    const joint = hash01(`${key}:joint${i}`);
    planks.push({ u0, u1, v0: 0, v1: 1, key: `${key}:board${i}` });
    lines.push(line(q, u1, 0, u1, 1), line(q, u0, joint, u1, joint));
    if (hash01(`${key}:dark${i}`) < 0.2) dark.push(shape(inset(q, u0, u1, 0, 1)));
  }
  return { planks, lines, dark };
}

function keepFloor(q: Quad, key: string): Art {
  const b = boards(q, key);
  return {
    detail: {
      lines: b.lines.join(''),
      patches: b.dark.join(''),
      relief: { ...NO_RELIEF, cracks: grain(q, b.planks) },
    },
  };
}

/** Two heavy joists running the length of the cell, plaster between. */
const keepCeiling = (q: Quad): Art => ({
  detail: plain([0.16, 0.34, 0.66, 0.84].map((u) => line(q, u, 0, u, 1))),
  accent: shape(inset(q, 0.16, 0.34, 0, 1)) + shape(inset(q, 0.66, 0.84, 0, 1)),
  accentColor: '#583a22',
  trim: ironwork(q, true),
});

/** Wet flags either side of a water channel down the cell, between lit curbs. */
function waterFloor(q: Quad, key: string): Art {
  const joint = 0.3 + hash01(`${key}:joint`) * 0.4;
  const lines = [
    line(q, 0.375, 0, 0.375, 1),
    line(q, 0.625, 0, 0.625, 1),
    line(q, 0, joint, 0.375, joint),
    line(q, 0.625, 1 - joint, 1, 1 - joint),
  ];
  const side = hash01(`${key}:puddle`) < 0.5 ? 0.06 : 0.7;
  const { box, polygon } = face(q);
  let stone = '',
    chips = '',
    moss = '',
    glints = '';
  let ripples = '';
  for (let y = 2; y < 64; y += 6) ripples += box(27 + hash01(key + ':water' + y) * 5, y, 4, 0.65);
  for (const x of [23, 37]) {
    const lip = x === 23 ? 25 : 38;
    for (let y = 0; y < 64; y += 16) {
      const chip = y + 3 + hash01(key + ':chip' + x + ':' + y) * 10;
      stone += box(x, y, 4, 15.3);
      chips += polygon([lip - 1, chip], [lip + 2, chip - 1], [lip, chip + 2]);
      moss += box(x === 23 ? 26 : 37, y + 2, 1, 10);
      glints += box(lip, y, 0.8, chip - y - 1);
    }
  }
  return {
    detail: {
      lines: lines.join(''),
      patches: shape(inset(q, side, side + 0.22, 0.2, 0.45)),
      relief: NO_RELIEF,
    },
    accent: shape(inset(q, 0.42, 0.58, 0, 1)),
    accentColor: '#2d5a70',
    trim: [
      { color: '#658792', path: ripples },
      { color: '#87887b', path: stone },
      { color: '#485d37', path: moss },
      { color: '#3a3e3b', path: chips },
      { color: '#c6c8b2', path: glints },
    ],
  };
}

/** A brick barrel vault, damp in patches. */
function waterCeiling(q: Quad, key: string): Art {
  const lines = [0.25, 0.5, 0.75].map((v) => line(q, 0, v, 1, v));
  for (let r = 0; r < 4; r++)
    for (const u of r % 2 ? [0.25, 0.75] : [0.5]) lines.push(line(q, u, r / 4, u, (r + 1) / 4));
  const u = hash01(`${key}:damp`) * 0.7;
  return { detail: plain(lines, [shape(inset(q, u, u + 0.3, 0.3, 0.6))]) };
}

/** Trodden earth with pale pebbles, and two cart ruts down the cell. */
function mineFloor(q: Quad, key: string): Art {
  const ruts = [0.28, 0.64].map((u) => shape(inset(q, u, u + 0.08, 0, 1)));
  const pebbles = [0, 1, 2, 3, 4, 5].map((i) => {
    const [u, v] = [hash01(`${key}:pu${i}`) * 0.94, hash01(`${key}:pv${i}`) * 0.94];
    return shape(inset(q, u, u + 0.05, v, v + 0.04));
  });
  const { box } = face(q);
  const banks = [16, 39].map((x) => box(x, 0, 2, 64) + box(x + 7, 0, 2, 64)).join('');
  const grooves = box(19, 0, 3, 64) + box(42, 0, 3, 64);
  const lines = [0.28, 0.36, 0.64, 0.72].map((u) => line(q, u, 0, u, 1));
  return {
    detail: {
      lines: lines.join(''),
      patches: ruts.join(''),
      relief: { ...NO_RELIEF, lights: pebbles.join(''), bevels: banks, undersides: grooves },
    },
  };
}

/** Rough rock overhead, held up by a timber cap across the middle of the cell. */
const mineCeiling = (q: Quad, key: string): Art => ({
  detail: rock(q, key),
  accent: shape(inset(q, 0, 1, 0.41, 0.59)),
  accentColor: TIMBER,
});

/** Boards under a long carpet runner with a border. */
function libraryFloor(q: Quad, key: string): Art {
  const { box, polygon } = face(q);
  let weave = '',
    binding = '';
  for (const y of [8, 24, 40, 56]) {
    for (const r of [4, 7]) {
      const diamond = (s: number) => polygon([32, y - s], [32 + s, y], [32, y + s], [32 - s, y]);
      weave +=
        diamond(r) + polygon([32, y - r + 1], [32 - r + 1, y], [32, y + r - 1], [32 + r - 1, y]);
    }
    for (const x of [19, 41]) {
      const gap = hash01(key + ':fray' + x + ':' + y) * 3;
      binding +=
        box(x, y - 8, 1, 16 - gap) + box(x + 3, y - 8 + gap, 1, 16 - gap) + box(x + 1, y - 1, 2, 2);
    }
  }
  const left = boards(q, key, 0, 1);
  const right = boards(q, key, 4, 5);
  const lines = [
    ...left.lines,
    ...right.lines,
    line(q, 0.33, 0, 0.33, 1),
    line(q, 0.67, 0, 0.67, 1),
  ];
  return {
    detail: plain(lines, [...left.dark, ...right.dark]),
    accent: shape(inset(q, 0.28, 0.72, 0, 1)),
    accentColor: '#5e2620',
    trim: [
      { color: '#843f30', path: weave },
      { color: '#ad854b', path: binding },
    ],
  };
}

/** Coffered timber: four deep square coffers between ribs. */
function libraryCeiling(q: Quad): Art {
  const coffers = [0, 0.5].flatMap((u) =>
    [0, 0.5].map((v) => inset(q, u + 0.06, u + 0.44, v + 0.06, v + 0.44)),
  );
  const deep = [0, 0.5].flatMap((u) =>
    [0, 0.5].map((v) => inset(q, u + 0.12, u + 0.38, v + 0.12, v + 0.38)),
  );
  return {
    detail: {
      lines: [line(q, 0.5, 0, 0.5, 1), line(q, 0, 0.5, 1, 0.5), ...coffers.map(shape)].join(''),
      patches: coffers.map(shape).join(''),
      relief: { ...NO_RELIEF, undersides: deep.map(shape).join('') },
    },
  };
}

/** Square tiles in two stones, checkered. */
function shrineFloor(q: Quad): Art {
  const lines = [0.25, 0.5, 0.75].flatMap((n) => [line(q, n, 0, n, 1), line(q, 0, n, 1, n)]);
  const dark: string[] = [];
  for (let i = 0; i < 4; i++)
    for (let j = (i + 1) % 2; j < 4; j += 2)
      dark.push(shape(inset(q, i / 4, (i + 1) / 4, j / 4, (j + 1) / 4)));
  return { detail: plain([line(q, 0, 0, 1, 0), ...lines], dark) };
}

/** A carved coffer: stepped squares round a rosette. */
const shrineCeiling = (q: Quad): Art => ({
  detail: {
    lines: [0.03, 0.17, 0.31].map((n) => shape(inset(q, n, 1 - n, n, 1 - n))).join(''),
    patches: shape(inset(q, 0.44, 0.56, 0.44, 0.56)),
    relief: { ...NO_RELIEF, bevels: shape(inset(q, 0.17, 0.83, 0.17, 0.31)) },
  },
});

/** A look's floor or ceiling art: `q` is turned `turn` quarters to the world. */
type Flat = (q: Quad, key: string, turn: number) => Art;

export const FLAT_ART: Record<DungeonViewStyle, Record<'floor' | 'ceiling', Flat>> = {
  crypt: { floor: cryptFloor, ceiling: cryptCeiling },
  keep: { floor: keepFloor, ceiling: keepCeiling },
  waterworks: { floor: waterFloor, ceiling: waterCeiling },
  mine: { floor: mineFloor, ceiling: mineCeiling },
  library: { floor: libraryFloor, ceiling: libraryCeiling },
  shrine: { floor: shrineFloor, ceiling: shrineCeiling },
};
