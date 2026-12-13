import { describe, expect, it } from 'vitest';
import type { Quad } from '../../src/render/dungeon-quad.ts';
import { FLAT_ART, turned } from '../../src/render/style-flat-art.ts';

const UNIT: Quad = [
  [0, 0],
  [64, 0],
  [64, 64],
  [0, 64],
];

/** Each closed shape in a path as its points. */
const shapes = (path: string): [number, number][][] =>
  path
    .split('Z')
    .filter(Boolean)
    .map((d) =>
      d
        .slice(1)
        .split('L')
        .map((p) => p.split(',').map(Number) as [number, number]),
    );

describe('the crypt floor', () => {
  it('lights each slab’s near edge, across the view, however the party faces', () => {
    for (const turn of [0, 1, 2, 3]) {
      const art = FLAT_ART.crypt.floor(turned(UNIT, turn), '3,4', turn);
      const lips = shapes(art.detail.relief.bevels);
      expect(lips).toHaveLength(2);
      for (const lip of lips) {
        const xs = lip.map(([x]) => x);
        const ys = lip.map(([, y]) => y);
        expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(
          Math.max(...ys) - Math.min(...ys),
        );
      }
      // The lit lip sits at the bottom of a slab, the near side; its shadow at the top.
      const shadows = shapes(art.detail.relief.undersides);
      const top = (s: [number, number][]) => Math.min(...s.map(([, y]) => y));
      expect(Math.max(...lips.map(top))).toBeGreaterThan(Math.max(...shadows.map(top)));
    }
  });

  it('keeps its slabs running with the world as the party turns', () => {
    const lines = (turn: number) =>
      FLAT_ART.crypt.floor(turned(UNIT, turn), '3,4', turn).detail.lines;
    expect(lines(1)).not.toBe(lines(0));
    expect(lines(2)).not.toBe(lines(1));
  });
});
