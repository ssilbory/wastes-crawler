import { describe, expect, it } from 'vitest';
import { parseLevelMap } from '../../src/data/dungeon-map.ts';
import { here } from '../../src/game/cwn/crawl/levels.ts';
import { enterSite } from '../../src/game/cwn/crawl/walk.ts';
import { crawlView, viewStyle } from '../../src/render/crawl-view.ts';
import { drawSurface, newFrame } from '../../src/render/pixel/frame.ts';
import { FACINGS } from '../../src/rules/grid.ts';
import { glows, MAT } from '../../src/render/pixel/palette.ts';
import { furnitureSprite } from '../../src/render/pixel/sprites.ts';
import { levelOf, matOf, seedOf } from '../../src/render/pixel/texel.ts';
import {
  bulkhead,
  conduit,
  poweredStrip,
  tile,
  utilityDoor,
} from '../../src/render/pixel/transit.ts';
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
    expect(surfaces).toEqual(
      new Set(['bulkhead', 'tile', 'conduit', 'utility-door', 'steel-stairs', undefined]),
    );
    const frame = newFrame();
    for (const panel of art.panels) drawSurface(frame, panel);
    expect(frame.mat).toContain(MAT.steel);
    expect(frame.mat).toContain(MAT.ceramic);
    expect(frame.mat).toContain(MAT.strip);
    expect(art.panels.some((p) => p.accent)).toBe(true);
    const display = art.panels.find((p) => p.furniture?.kind === 'transit-display');
    if (!display) throw new Error('missing entrance display');
    const materials = furnitureSprite(display, frame).layers.map((layer) => layer.mat);
    expect(new Set(materials)).toEqual(
      new Set([MAT.steel, MAT.ceramic, MAT.iron, MAT.ochre, MAT.water]),
    );
    expect(materials.some(glows)).toBe(false);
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

  it('shows a raider camp’s parked vehicle until it runs or is taken', () => {
    const h = scene();
    h.level = { ...h.level, features: [{ kind: 'vehicle', at: { x: 1, y: 0 } }] };
    const keys = () => crawlView(h).panels.flatMap((p) => (p.furniture ? [p.furniture.kind] : []));
    h.crawl.raid = { hideout: 'x', alert: 0, pool: 1, byDay: false, runnerAt: 3, ride: null };
    expect(keys()).toEqual(['vehicle']);
    h.crawl.raid.runnerAt = null;
    expect(keys()).toEqual([]);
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
    [tile, [MAT.iron, MAT.ochre, MAT.ceramic]],
    [utilityDoor, [MAT.ochre, MAT.iron, MAT.steel, MAT.strip]],
    [conduit, [MAT.strip, MAT.steel, MAT.ceiling, MAT.iron]],
  ] as const) {
    const swatch = () =>
      Array.from({ length: 64 * 64 }, (_, i) => texture((i % 64) / 64, (i >> 6) / 64, 18));
    const texels = swatch();
    expect(new Set(texels.map(matOf))).toEqual(new Set(expected));
    expect(texels).toEqual(swatch());
  }
});

it('casts light beneath working fixtures and leaves failed fixtures dark', () => {
  const seeds = Array.from({ length: 20 }, (_, i) => seedOf(`${i},0`));
  const working = seeds.find(poweredStrip) as number;
  const failed = seeds.find((seed) => !poweredStrip(seed)) as number;
  expect(matOf(conduit(0.49, 0.48, working))).toBe(MAT.strip);
  expect(matOf(conduit(0.49, 0.48, failed))).toBe(MAT.steel);
  expect(levelOf(tile(0.49, 0.48, working))).toBeGreaterThan(
    levelOf(tile(0.49, 0.48, failed)) + 0.35,
  );
  expect(levelOf(bulkhead(0.4, 0.15, working))).toBeGreaterThan(
    levelOf(bulkhead(0.4, 0.15, failed)),
  );
});

it('keeps the painted stripes on the same world axis when the crew turns', () => {
  const hub = transitScene();
  for (const [quarter, facing] of FACINGS.entries()) {
    const art = crawlView({ ...hub, crawl: { ...hub.crawl, facing } });
    const floor = art.panels.find((p) => p.key === 'floor-0-0');
    if (!floor) throw new Error('missing floor below the crew');
    expect(floor.surfaceTurn).toBe(quarter);
    const frame = newFrame(64, 64);
    drawSurface(frame, {
      ...floor,
      quad: [
        [0, 0],
        [64, 0],
        [64, 64],
        [0, 64],
      ],
    });
    const at = (x: number, y: number) => frame.mat[y * 64 + x];
    expect(at(20, 25)).toBe(quarter % 2 === 0 ? MAT.ochre : MAT.ceramic);
    expect(at(25, 20)).toBe(quarter % 2 === 0 ? MAT.ceramic : MAT.ochre);
  }
});

it('uses steel treads on stairs in both directions', () => {
  const hub = transitScene();
  for (const marker of ['<', '>']) {
    const parsed = parseLevelMap(['+-+', `|${marker}|`, '+-+']);
    if (!parsed.ok) throw new Error('test map failed to parse');
    const art = crawlView({ ...hub, map: parsed.map, crawl: { ...hub.crawl, at: { x: 0, y: 0 } } });
    const stairs = art.panels.find((p) => p.surface === 'steel-stairs');
    if (!stairs) throw new Error('missing station stairs');
    expect(stairs.kind).toBe(marker === '<' ? 'up' : 'down');
    const frame = newFrame(64, 64);
    drawSurface(frame, {
      ...stairs,
      quad: [
        [0, 0],
        [64, 0],
        [64, 64],
        [0, 64],
      ],
    });
    expect(new Set(frame.mat)).toEqual(new Set([MAT.steel]));
  }
});

it.each([
  ['shop', '#ffd196', 'shop-wall', 'shop-floor', 'shop-ceiling', 'shop-door', MAT.flame],
  ['relay', '#c4daf1', 'relay-wall', 'relay-floor', 'relay-tray', 'relay-door', MAT.signal],
] as const)(
  'gives the %s distinct surfaces, fixtures and entrance props',
  (style, tint, wall, floor, ceiling, door, glow) => {
    const hub = transitScene();
    const styled = { ...hub, site: { ...hub.site, view: { style, entry: ENTRY } } };
    const art = crawlView(styled);
    expect(art.light).toMatchObject({ tint, flicker: false });
    expect(new Set(art.panels.map((p) => p.surface))).toEqual(
      new Set([wall, floor, ceiling, door, 'steel-stairs', undefined]),
    );
    const frame = newFrame();
    for (const panel of art.panels) drawSurface(frame, panel);
    expect(frame.mat).toContain(glow);
    const exhibit = art.panels.find((p) => p.furniture?.kind === `${style}-display`);
    if (!exhibit) throw new Error('missing entrance prop');
    const layers = furnitureSprite(exhibit, frame).layers.map((layer) => layer.mat);
    expect(layers).toContain(style === 'shop' ? MAT.ochre : MAT.signal);
  },
);

it('keeps the relay cable trays on the same world axis when the crew turns', () => {
  const hub = transitScene();
  const relay = { ...hub, site: { ...hub.site, view: { style: 'relay' as const } } };
  for (const [quarter, facing] of FACINGS.entries()) {
    const art = crawlView({ ...relay, crawl: { ...relay.crawl, facing } });
    const tray = art.panels.find((p) => p.key === 'ceiling-0-0');
    if (!tray) throw new Error('missing tray above the crew');
    const frame = newFrame(64, 64);
    drawSurface(frame, {
      ...tray,
      quad: [
        [0, 0],
        [64, 0],
        [64, 64],
        [0, 64],
      ],
    });
    expect(tray.surfaceTurn).toBe(quarter);
    expect(frame.mat[10 * 64 + 21]).toBe(quarter % 2 === 0 ? MAT.ceramic : MAT.ceiling);
    expect(frame.mat[21 * 64 + 10]).toBe(quarter % 2 === 0 ? MAT.ceiling : MAT.ceramic);
  }
});
