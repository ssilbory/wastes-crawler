import { describe, expect, it } from 'vitest';
import type { Free } from '../../../src/render/foot/foot-cells.ts';
import { footScene } from '../../../src/render/foot/foot-scene.ts';
import { cover, cross, crowd, many, WINDOWS } from './scene-setup.ts';

describe('the foes’ plans in the scene', () => {
  it('puts each foe’s plan on its plate, clear of every plate, button and tag, in any window', () => {
    for (const [name, w, h, text] of WINDOWS)
      for (let i = 0; i < 40; i++) {
        const free = ['party', 'enemy'].flatMap((side) =>
          (['close', 'far', 'close'] as const).map((band, n) =>
            cover(`${side}${n}`, n, { side, band } as Partial<Free>),
          ),
        );
        const scene = footScene(
          crowd(`${i}`),
          { w, h, text },
          {},
          { free, pieces: 4, plans: true },
        );
        const plans = scene.standing.flatMap((s) => (s.plan ? [s.plan] : []));
        const what = `${name} ${i}`;
        expect(plans.length, what).toBe(scene.standing.filter((s) => s.side === 'enemy').length);
        const rest = [
          ...scene.standing.map((s) => s.plate),
          ...scene.more.map((m) => m.box),
          ...scene.free.map((f) => f.tag),
        ];
        plans.forEach((p, k) => {
          expect(p.x >= 0 && p.y >= 0 && p.x + p.w <= w && p.y + p.h <= h, what).toBe(true);
          for (const b of [...rest, ...plans.slice(k + 1)]) expect(cross(p, b), what).toBe(false);
        });
      }
  });

  it('shows no plans in a fight that has none', () => {
    const scene = footScene(many(2, { side: 'enemy' }), { w: 1260, h: 442 });
    expect(scene.standing.map((s) => s.plan)).toEqual([null, null]);
  });
});
