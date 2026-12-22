// The smooth-shapes view's walls for styled dungeons (style-view.ts): each look's masonry, which is
// also the wall round a door, and its wall with its features, laid inside the panel's quad so they
// recede with it. Variation comes from a hash of the cell and side, so a cell's walls differ.
import { hash01, inQuad, inset, line, pt, shape, type Quad } from './dungeon-quad.ts';
import { NO_RELIEF, relief, type Stone } from './dungeon-relief.ts';
import { arch, coursed, deep, rock, TIMBER, type Art } from './style-art.ts';
import { noise, seedOf } from './pixel/texel.ts';

function cryptMasonry(q: Quad, key: string): Art {
  const c = coursed(q, key, [0, 1 / 3, 2 / 3, 1], 2);
  const r = relief(q, c.stones, { lit: 'top', grime: true, cracks: true });
  return { detail: { lines: c.lines, patches: '', relief: r } };
}

/** The same niche positions and remains as the pixel view, in the wall's own coordinates. */
function cryptWall(q: Quad, key: string): Art {
  const seed = seedOf(key);
  const niches: string[] = [];
  const rims: string[] = [];
  const bones: string[] = [];
  const lines: string[] = [];
  const shadows: string[] = [];
  const box = (x: number, y: number, w: number, h: number) =>
    shape(inset(q, x / 64, (x + w) / 64, y / 64, (y + h) / 64));
  const point = (x: number, y: number) => pt(inQuad(q, x / 64, y / 64));
  for (const row of [0, 1]) {
    const base = 24 + row * 28;
    const spring = base - 7;
    lines.push(line(q, 0, (base + 3) / 64, 1, (base + 3) / 64));
    lines.push(line(q, 0.5, (base - 24) / 64, 0.5, (base + 3) / 64));
    for (const col of [0, 1]) {
      const mid = 16 + col * 32;
      const opening = (r: number) => arch(q, mid / 64, r / 64, spring / 64, r / 64, base / 64);
      const hollow = opening(11);
      niches.push(hollow);
      lines.push(hollow, opening(15));
      shadows.push(opening(12), box(mid - 14, base + 1, 28, 1.5));
      rims.push(box(mid - 14, base, 28, 1), box(mid - 3, spring - 15, 6, 3));
      for (let i = 0; i <= 7; i++) {
        const a = (i * Math.PI) / 7;
        const edge = (r: number) => point(mid + r * Math.cos(a), spring - r * Math.sin(a));
        lines.push('M' + edge(11) + 'L' + edge(15));
      }
      const pick = noise(seed, row, col, 3);
      if (pick >= 0.8) continue;
      const skull = mid + (pick < 0.4 ? -5 : 5);
      const bundle = mid + (pick < 0.4 ? -1 : -8);
      bones.push(box(bundle, base - 2, 9, 1), box(bundle + 2, base - 4, 5, 1));
      const outline = [
        [-3, 3],
        [-3, 7],
        [-2, 8],
        [2, 8],
        [3, 7],
        [3, 3],
        [1.7, 2],
        [1.7, 0.6],
        [-1.7, 0.6],
        [-1.7, 2],
      ] as const;
      bones.push('M' + outline.map(([x, h]) => point(skull + x, base - h)).join('L') + 'Z');
      // Opposite winding cuts the eye sockets and nose out of the pale silhouette.
      for (const offset of [-2.25, 0.65]) bones.push(box(skull + offset, base - 3, 1.6, -1.8));
      bones.push(box(skull - 0.4, base - 1.8, 0.8, -1.2));
    }
  }
  const hollows = niches.join('');
  return {
    detail: {
      lines: lines.join(''),
      patches: hollows,
      relief: {
        ...NO_RELIEF,
        undersides: shadows.join(''),
        bevels: rims.join(''),
        grime: [...deep(hollows), hollows, box(0, 56, 64, 8)],
      },
    },
    accent: bones.join(''),
    accentColor: '#d8ccae',
  };
}

const PLATE = 0.12;

function keepMasonry(q: Quad, key: string, posts = ''): Art {
  const c = coursed(q, key, [PLATE, 0.34, 0.56, 0.78, 1], 2);
  return {
    detail: {
      lines: line(q, 0, PLATE, 1, PLATE) + c.lines,
      patches: '',
      relief: relief(q, c.stones, { lit: 'top', grime: true, cracks: true }),
    },
    accent: shape(inset(q, 0, 1, 0, PLATE)) + posts,
    accentColor: TIMBER,
  };
}

/** The keep's masonry between two timber posts at the cell's corners. */
const keepWall = (q: Quad, key: string): Art =>
  keepMasonry(
    q,
    key,
    [inset(q, 0, 0.06, PLATE, 1), inset(q, 0.94, 1, PLATE, 1)].map(shape).join(''),
  );

function waterMasonry(q: Quad, key: string): Art {
  const c = coursed(
    q,
    key,
    [0, 1, 2, 3, 4, 5, 6].map((r) => r / 6),
    4,
  );
  const streaks = [0, 1, 2].map((i) => {
    const u = 0.05 + hash01(`${key}:streak${i}`) * 0.88;
    return shape(inset(q, u, u + 0.02, 0, 0.3 + hash01(`${key}:drip${i}`) * 0.4));
  });
  const tops = Array.from({ length: 9 }, (_, i) =>
    inQuad(q, i / 8, 0.82 + hash01(`${key}:moss${i}`) * 0.1),
  );
  return {
    detail: {
      lines: c.lines,
      patches: streaks.join(''),
      relief: relief(q, c.stones, { lit: 'top', grime: true, cracks: false }),
    },
    accent: `M${[inQuad(q, 0, 1), ...tops, inQuad(q, 1, 1)].map(pt).join('L')}Z`,
    accentColor: '#4b6631',
  };
}

/** The wet masonry with a culvert's arched mouth at its foot. */
function waterWall(q: Quad, key: string): Art {
  const m = waterMasonry(q, key);
  const mouth = arch(q, 0.5, 0.14, 0.78, 0.14, 0.95);
  const r = m.detail.relief;
  return {
    ...m,
    detail: {
      ...m.detail,
      patches: m.detail.patches + mouth,
      relief: {
        ...r,
        bevels: r.bevels + arch(q, 0.5, 0.18, 0.78, 0.18, 0.95),
        undersides: r.undersides + mouth,
        grime: [...r.grime, ...deep(mouth)],
      },
    },
  };
}
/** The rock propped by two timber posts under a cap beam. */
function mineWall(q: Quad, key: string): Art {
  const props = [
    inset(q, 0, 1, 0, 0.09),
    inset(q, 0.03, 0.13, 0.09, 1),
    inset(q, 0.87, 0.97, 0.09, 1),
  ];
  return { detail: rock(q, key), accent: props.map(shape).join(''), accentColor: TIMBER };
}

/** Wainscot: framed panels of dark wood, each field raised and lit along its top. */
function libraryMasonry(q: Quad, key: string): Art {
  const fields: Stone[] = [];
  const lines = [line(q, 1 / 3, 0, 1 / 3, 1), line(q, 2 / 3, 0, 2 / 3, 1), line(q, 0, 0.5, 1, 0.5)];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 2; j++) {
      const [u0, v0] = [i / 3 + 0.05, j / 2 + 0.06];
      fields.push({ u0, u1: u0 + 0.23, v0, v1: v0 + 0.38, key: `${key}:field${i}${j}` });
      lines.push(shape(inset(q, u0, u0 + 0.23, v0, v0 + 0.38)));
    }
  const r = relief(q, fields, { lit: 'top', grime: false, cracks: false });
  return { detail: { lines: lines.join(''), patches: '', relief: r } };
}

const SHELVES = [0, 1, 2].map((k) => [(21 * k + 3) / 64, (21 * k + 21) / 64] as const);
const [SIDE, OTHER_SIDE] = [0.047, 0.953];

/** Shelves of books, spines of many heights, a few paler and the odd one missing. */
function libraryWall(q: Quad, key: string): Art {
  const lines = [line(q, SIDE, 0, SIDE, 1), line(q, OTHER_SIDE, 0, OTHER_SIDE, 1)];
  const backs: string[] = [];
  const books: string[] = [];
  const pale: string[] = [];
  SHELVES.forEach(([v0, v1], s) => {
    lines.push(line(q, 0, v0, 1, v0), line(q, 0, v1, 1, v1));
    backs.push(shape(inset(q, SIDE, OTHER_SIDE, v0, v1)));
    for (let u = SIDE, b = 0; u < 0.92; b++) {
      const width = 0.03 + hash01(`${key}:w${s}:${b}`) * 0.035;
      const pick = hash01(`${key}:b${s}:${b}`);
      const top = v0 + 0.02 + hash01(`${key}:t${s}:${b}`) * 0.08;
      const spine = shape(inset(q, u, Math.min(u + width, OTHER_SIDE), top, v1));
      if (pick < 0.92) books.push(spine);
      if (pick < 0.35) pale.push(spine);
      lines.push(line(q, u, top, u, v1));
      u += width;
    }
  });
  return {
    detail: {
      lines: lines.join(''),
      patches: backs.join(''),
      relief: { ...NO_RELIEF, lights: pale.join('') },
    },
    accent: books.join(''),
    accentColor: '#6d3326',
  };
}

/** Carved stone: a frieze of chevrons, smooth blocks, and a moulded plinth. */
function shrineMasonry(q: Quad, key: string): Art {
  const c = coursed(q, key, [0.19, 0.53, 0.875], 2);
  const chevrons = Array.from({ length: 17 }, (_, i) => inQuad(q, i / 16, i % 2 ? 0.05 : 0.14));
  const r = relief(q, c.stones, { lit: 'top', grime: false, cracks: true });
  const rules = [0.03, 0.16, 0.19, 0.875].map((v) => line(q, 0, v, 1, v)).join('');
  return {
    detail: {
      lines: `${rules}M${chevrons.map(pt).join('L')}${c.lines}`,
      patches: '',
      relief: { ...r, bevels: r.bevels + shape(inset(q, 0, 1, 0.03, 0.16)) },
    },
  };
}

/** The carved masonry with an arched alcove where embers glow in a bowl. */
function shrineWall(q: Quad, key: string): Art {
  const m = shrineMasonry(q, key);
  const alcove = arch(q, 0.5, 0.16, 0.5, 0.18, 0.8);
  return {
    detail: {
      ...m.detail,
      patches: alcove + shape(inset(q, 0.4, 0.6, 0.72, 0.78)),
      relief: {
        ...m.detail.relief,
        undersides: m.detail.relief.undersides + alcove,
        grime: deep(alcove),
      },
    },
    accent: shape(inset(q, 0.42, 0.58, 0.67, 0.73)),
    accentColor: '#e8742f',
  };
}

export const WALL_ART = {
  crypt: { masonry: cryptMasonry, wall: cryptWall },
  keep: { masonry: (q: Quad, key: string) => keepMasonry(q, key), wall: keepWall },
  waterworks: { masonry: waterMasonry, wall: waterWall },
  mine: { masonry: (q: Quad, key: string): Art => ({ detail: rock(q, key) }), wall: mineWall },
  library: { masonry: libraryMasonry, wall: libraryWall },
  shrine: { masonry: shrineMasonry, wall: shrineWall },
} as const;
