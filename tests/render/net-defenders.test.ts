import { expect, it } from 'vitest';
import { defendersOf } from '../../src/game/cwn/net/graph.ts';
import { DEFENDER_ART } from '../../src/render/net-defenders.ts';
import { ctx } from '../game/cwn/wastes/helpers.ts';

it('draws a distinct portrait for each Demon and watchdog guarding a site', () => {
  const ids = new Set(
    ctx.networks.networks.flatMap((net) => defendersOf(ctx, net).map((d) => d.id)),
  );
  const shapes = new Set<string>();
  for (const id of ids) {
    const art = DEFENDER_ART.get(id);
    expect(art, id).toBeDefined();
    for (const [fill, path] of art ?? []) {
      expect(fill).toMatch(/^#[0-9a-f]{6}$/);
      expect(path).toMatch(/^M/);
    }
    shapes.add(JSON.stringify(art?.map(([, path]) => path)));
  }
  expect(shapes.size).toBe(ids.size);
});
