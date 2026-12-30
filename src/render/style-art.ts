// Helpers the styled dungeons' smooth-shapes art shares (style-wall-art.ts, style-flat-art.ts):
// coursed blocks, arches, a hollow's shadow, and rough rock, laid inside a panel's quad.
import type { Panel } from './dungeon-panel.ts';
import { hash01, inQuad, line, pt, type Quad } from './dungeon-quad.ts';
import { NO_RELIEF, type Relief, type Stone } from './dungeon-relief.ts';

/** A surface's lines, patches, and relief, and the paint in its own colour over them. */
export interface Art extends Pick<Panel, 'accent' | 'accentColor' | 'trim'> {
  detail: { lines: string; patches: string; relief: Relief };
}

export const TIMBER = '#5e4027';

/** Courses between the `edges` down the face, `per` stones a course, each course half offset. */
export function coursed(q: Quad, key: string, edges: number[], per: number) {
  const lines: string[] = [];
  const stones: Stone[] = [];
  for (let r = 0; r + 1 < edges.length; r++) {
    const [v0, v1] = [edges[r] as number, edges[r + 1] as number];
    if (r > 0) lines.push(line(q, 0, v0, 1, v0));
    const shift = (r % 2) / 2;
    const cuts = [0];
    for (let k = 1; k - shift < per; k++) cuts.push((k - shift) / per);
    cuts.push(1);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [u0, u1] = [cuts[i] as number, cuts[i + 1] as number];
      if (i > 0) lines.push(line(q, u0, v0, u0, v1));
      stones.push({ u0, u1, v0, v1, key: `${key}:${r}:${i}` });
    }
  }
  return { lines: lines.join(''), stones };
}

/** An arch `half` wide either side of `mid`, springing at `spring`, rising `rise`, open to `base`. */
export function arch(
  q: Quad,
  mid: number,
  half: number,
  spring: number,
  rise: number,
  base: number,
) {
  const arc = Array.from({ length: 9 }, (_, i) => {
    const a = (Math.PI * i) / 8;
    return inQuad(q, mid + half * Math.cos(a), spring - rise * Math.sin(a));
  });
  const ends = [inQuad(q, mid + half, base), ...arc, inQuad(q, mid - half, base)];
  return `M${ends.map(pt).join('L')}Z`;
}

/** A hollow's shadow: each grime band darkens on its own, so two deepen it past a patch. */
export const deep = (hollow: string): string[] => [hollow, hollow];

/** Rough rock: a grid of jittered points, its rows and columns wavering seams between facets. */
export function rock(q: Quad, key: string): Art['detail'] {
  const at = (i: number, j: number) => {
    const ju = i % 3 ? (hash01(`${key}:u${i}${j}`) - 0.5) * 0.18 : 0;
    const jv = j % 3 ? (hash01(`${key}:v${i}${j}`) - 0.5) * 0.18 : 0;
    return inQuad(q, i / 3 + ju, j / 3 + jv);
  };
  const seam = (pts: number[][]) =>
    `M${pts.map(([i, j]) => pt(at(i as number, j as number))).join('L')}`;
  const lines: string[] = [];
  const dark: string[] = [];
  const light: string[] = [];
  for (const n of [1, 2]) {
    lines.push(seam([0, 1, 2, 3].map((i) => [i, n])));
    lines.push(seam([0, 1, 2, 3].map((j) => [n, j])));
  }
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) {
      const pick = hash01(`${key}:facet${i}${j}`);
      const corners = [
        [i, j],
        [i + 1, j],
        [i + 1, j + 1],
        [i, j + 1],
      ];
      if (pick < 0.3) dark.push(`${seam(corners)}Z`);
      else if (pick > 0.75) light.push(`${seam(corners)}Z`);
    }
  return {
    lines: lines.join(''),
    patches: dark.join(''),
    relief: {
      ...NO_RELIEF,
      lights: light.join(''),
      bevels: light.join(''),
      undersides: dark.join(''),
    },
  };
}

/** Place smooth details on the same 64-unit grid as the pixel textures. */
export function face(q: Quad) {
  const at = (x: number, y: number) => pt(inQuad(q, x / 64, y / 64));
  const polygon = (...points: [number, number][]) =>
    'M' + points.map(([x, y]) => at(x, y)).join('L') + 'Z';
  const box = (x: number, y: number, w: number, h: number) =>
    polygon([x, y], [x + w, y], [x + w, y + h], [x, y + h]);
  return { box, polygon, at };
}
