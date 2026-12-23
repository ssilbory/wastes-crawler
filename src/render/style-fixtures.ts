import type { Quad } from './dungeon-quad.ts';
import { NO_RELIEF } from './dungeon-relief.ts';
import { noise, seedOf } from './pixel/texel.ts';
import { arch, face, rock, type Art } from './style-art.ts';
import { saltHeight, volume } from './style-patterns.ts';

/** Straps sit over the timbers, with a lighter edge and paired studs. */
export function ironwork(q: Quad, ceiling: boolean) {
  const { box } = face(q);
  let iron = '',
    studs = '';
  for (const x of ceiling ? [10, 42] : [0, 59]) {
    for (const y of ceiling ? [12, 44] : [0, 47]) {
      const width = ceiling ? 12 : 5;
      iron += box(x, y, width, ceiling ? 7 : 5);
      studs += box(x, y, width, 0.6);
      for (const dx of ceiling ? [3, 8] : [2]) studs += box(x + dx, y + 2, 1.3, 1.3);
    }
  }
  return [
    { color: '#414045', path: iron },
    { color: '#b7b4a6', path: studs },
  ];
}

export function mineWall(q: Quad, key: string): Art {
  const { box, polygon } = face(q);
  const seed = seedOf(key);
  const timber = box(0, 0, 64, 6) + box(2, 6, 7, 58) + box(55, 6, 7, 58);
  const braces =
    polygon([9, 13], [16, 6], [22, 6], [9, 19]) + polygon([55, 13], [48, 6], [42, 6], [55, 19]);
  let salt = '';
  for (let i = 0; i < 6; i++) {
    const x = 9 + i * (46 / 6);
    const a = saltHeight(seed, i),
      b = saltHeight(seed, i + 1);
    const w = 46 / 6;
    const mid = (a + b) / 2;
    const chip = noise(seed, i, 2, 38) * 2;
    salt += polygon(
      [x, a - 0.6],
      [x + w * 0.6, mid - chip],
      [x + w, b - 0.6],
      [x + w, b + 0.6],
      [x + w * 0.3, mid + 1.5],
      [x, a + 0.6],
    );
  }
  return {
    detail: rock(q, key),
    accent: timber + braces,
    accentColor: '#432b1e',
    trim: [{ color: '#c7bda7', path: salt }],
  };
}

const LEATHER = ['#793a2e', '#4a593e', '#8c663e', '#907357', '#7e4d39', '#543525'];

export function libraryWall(q: Quad, key: string): Art {
  const { box } = face(q);
  const seed = seedOf(key);
  let backs = '',
    gilt = '',
    lips = '';
  const spines = LEATHER.map(() => '');
  for (let row = 0; row < 3; row++) {
    const y = row * 21;
    backs += box(3, y + 3, 25, 18) + box(35, y + 3, 25, 18);
    lips += box(0, y, 64, 1);
    for (let book = 0; book < 10; book++) {
      const { pick, top, gilt: tooled } = volume(seed, row, book);
      if (pick > 0.92) continue;
      const x = 4 + book * 5 + (book >= 5 ? 7 : 0);
      spines[Math.floor(pick * LEATHER.length)] += box(x, y + top, 4, 21 - top);
      if (tooled) gilt += box(x, y + top + 2, 4, 0.8) + box(x, y + 18, 4, 0.8);
    }
  }
  return {
    detail: { lines: backs, patches: '', relief: { ...NO_RELIEF, bevels: lips } },
    accent: backs,
    accentColor: '#241817',
    trim: [
      ...LEATHER.map((color, i) => ({ color, path: spines[i] as string })),
      { color: '#c69c54', path: gilt },
    ],
  };
}

/** The bowl stays inside the raised recess, above a projecting sill. */
export function shrineAlcove(q: Quad, m: Art): Art {
  const { at, box, polygon } = face(q);
  const opening = (r: number) => arch(q, 0.5, r / 64, 0.5, r / 64, 51 / 64);
  const alcove = opening(10);
  const sill = box(15, 51, 34, 3);
  const bowl = polygon([24, 46], [40, 46], [35, 51], [29, 51]);
  let joints = '';
  for (let i = 0; i <= 9; i++) {
    const angle = (i * Math.PI) / 9;
    const edge = (r: number) => at(32 + r * Math.cos(angle), 32 - r * Math.sin(angle));
    joints += 'M' + edge(10) + 'L' + edge(16);
  }
  const coals = polygon([26, 46], [27, 43], [30, 44], [32, 42], [35, 44], [37, 43], [38, 46]);
  return {
    detail: {
      lines: m.detail.lines + opening(16) + alcove + joints + sill + bowl,
      patches: '',
      relief: {
        ...m.detail.relief,
        bevels: m.detail.relief.bevels + opening(16) + box(15, 51, 34, 1),
        undersides: m.detail.relief.undersides + opening(12) + box(15, 54, 34, 1),
      },
    },
    trim: [
      { color: '#38271f', path: alcove },
      { color: '#613a20', path: arch(q, 0.5, 8 / 64, 42 / 64, 10 / 64, 51 / 64) },
      { color: '#926337', path: box(29, 16, 6, 6) },
      { color: '#342b26', path: bowl },
      { color: '#e8742f', path: coals },
      { color: '#ffc459', path: box(28, 44.5, 8, 1.5) },
    ],
  };
}
