import { describe, expect, it } from 'vitest';
import { parseLevelMap } from '../../src/data/dungeon-map.ts';
import { here } from '../../src/game/cwn/crawl/levels.ts';
import { enterSite } from '../../src/game/cwn/crawl/walk.ts';
import { crawlView } from '../../src/render/crawl-view.ts';
import { drawSurface, newFrame } from '../../src/render/pixel/frame.ts';
import { MAT } from '../../src/render/pixel/palette.ts';
import { matOf } from '../../src/render/pixel/texel.ts';
import { bulkhead, conduit, tile, utilityDoor } from '../../src/render/pixel/transit.ts';
import { atSite, crawlCtx } from '../game/cwn/crawl/helpers.ts';

function scene() {
  const w = atSite();
  enterSite(crawlCtx, w);
  return here(crawlCtx, w);
}

describe('Chrome crawl view', () => {
  it('gives the Hub steel, tile, utility doors and conduits, with entrance scenery', () => {
    const h = scene();
    const hub = { ...h, site: { ...h.site, id: 'transit-hub' } };
    const art = crawlView(hub);
    expect(art.light).toMatchObject({ tint: '#bceee8', flicker: false });
    const surfaces = new Set(art.panels.map((p) => p.surface));
    expect(surfaces).toEqual(new Set(['bulkhead', 'tile', 'conduit', 'utility-door', undefined]));
    const frame = newFrame();
    for (const panel of art.panels) drawSurface(frame, panel);
    expect(frame.mat).toContain(MAT.steel);
    expect(frame.mat).toContain(MAT.ceramic);
    expect(frame.mat).toContain(MAT.strip);
    expect(art.panels.some((p) => p.accent)).toBe(true);
    expect(art.panels.some((p) => p.furniture?.kind === 'transit-display')).toBe(true);
    const lower = { ...hub, crawl: { ...hub.crawl, level: 1 } };
    expect(crawlView(lower).panels.some((p) => p.furniture?.kind === 'transit-display')).toBe(
      false,
    );
  });

  it('shows live devices down open corridors and hides completed or obstructed ones', () => {
    const h = scene();
    h.level = {
      ...h.level,
      features: [
        { kind: 'terminal', at: { x: 1, y: 0 } },
        { kind: 'sentry', at: { x: 2, y: 0 }, sentry: 'sentry-rifle' },
        { kind: 'camera', at: { x: 3, y: 0 } },
      ],
    };
    const keys = () => crawlView(h).panels.flatMap((p) => (p.furniture ? [p.furniture.kind] : []));
    expect(crawlView(h).light.source).toBe('torch');
    expect(keys()).toEqual(['sentry', 'terminal']);
    h.state.done.push('0:2,0:sentry');
    expect(keys()).toEqual(['terminal']);
  });

  it('supports a transit view with no reachable entrance display', () => {
    const h = scene();
    const hub = { ...h, site: { ...h.site, id: 'transit-hub' } };
    for (const row of ['|<|', '|T|']) {
      const parsed = parseLevelMap(['+-+', row, '+-+']);
      if (!parsed.ok) throw new Error('test map failed to parse');
      const art = crawlView({ ...hub, map: parsed.map });
      expect(art.panels.some((p) => p.furniture?.kind === 'transit-display')).toBe(false);
    }
  });
});

it('makes deterministic industrial textures with seams, worn tile and emissive strips', () => {
  for (const [texture, expected] of [
    [bulkhead, [MAT.ochre, MAT.iron, MAT.steel]],
    [tile, [MAT.iron, MAT.ceramic]],
    [utilityDoor, [MAT.ochre, MAT.iron, MAT.steel, MAT.strip]],
    [conduit, [MAT.strip, MAT.steel, MAT.ceiling]],
  ] as const) {
    const swatch = () =>
      Array.from({ length: 64 * 64 }, (_, i) => texture((i % 64) / 64, (i >> 6) / 64, 18));
    const texels = swatch();
    expect(new Set(texels.map(matOf))).toEqual(new Set(expected));
    expect(texels).toEqual(swatch());
  }
});
