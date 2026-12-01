import { describe, expect, it } from 'vitest';
import { parseLevelMap } from '../../src/data/dungeon-map.ts';
import { here } from '../../src/game/cwn/crawl/levels.ts';
import { enterSite } from '../../src/game/cwn/crawl/walk.ts';
import { crawlView, viewStyle } from '../../src/render/crawl-view.ts';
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

const ENTRY = 'A dead kiosk stands ahead.';
const transitScene = (entry: string | null = ENTRY) => {
  const h = scene();
  const view =
    entry === null ? { style: 'transit' as const } : { style: 'transit' as const, entry };
  return { ...h, site: { ...h.site, id: 'freight-depot', view } };
};
const hasDisplay = (art: ReturnType<typeof crawlView>) =>
  art.panels.some((p) => p.furniture?.kind === 'transit-display');

describe('Chrome crawl view', () => {
  it('gives a transit site steel, tile, utility doors and conduits, with entrance scenery', () => {
    const hub = transitScene();
    expect(viewStyle(hub)).toBe('transit');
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
    expect(hasDisplay(art)).toBe(true);
    const lower = { ...hub, crawl: { ...hub.crawl, level: 1 } };
    expect(hasDisplay(crawlView(lower))).toBe(false);
  });

  it('draws the transit look without a display when the site gives no entry note', () => {
    const art = crawlView(transitScene(null));
    expect(art.light).toMatchObject({ tint: '#bceee8' });
    expect(art.panels.some((p) => p.surface === 'bulkhead')).toBe(true);
    expect(hasDisplay(art)).toBe(false);
  });

  it('draws the plain look for a site without a view, whatever its id', () => {
    const h = scene();
    const plain = { ...h, site: { ...h.site, id: 'transit-hub' } };
    expect(plain.site.view).toBeUndefined();
    expect(viewStyle(plain)).toBeNull();
    const art = crawlView(plain);
    expect(art.light.source).toBe('torch');
    expect(art.panels.some((p) => p.surface === 'bulkhead')).toBe(false);
    expect(hasDisplay(art)).toBe(false);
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
    const hub = transitScene();
    for (const row of ['|<|', '|T|']) {
      const parsed = parseLevelMap(['+-+', row, '+-+']);
      if (!parsed.ok) throw new Error('test map failed to parse');
      const art = crawlView({ ...hub, map: parsed.map });
      expect(hasDisplay(art)).toBe(false);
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
