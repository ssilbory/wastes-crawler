// Chrome crawl drawing data. A site's entry display is scenery inside the way in.
import type { CrawlViewStyle } from '../data/schemas/cwn/crawl.ts';
import { INDUSTRIAL_LIGHT, industrialPanel } from './industrial-view.ts';
import { inSight, liveAt, type Here } from '../game/cwn/crawl/levels.ts';
import { vehicleParked } from '../game/cwn/crawl/raid.ts';
import { ahead, cellKey, FACINGS, type Cell } from '../rules/grid.ts';
import { inset, line, shape, type Quad } from './dungeon-quad.ts';
import { walkLight, type LightView } from './dungeon-light.ts';
import { viewPanels, type Panel } from './dungeon-view.ts';
import type { FurnitureKind } from './furniture-art.ts';
import { poweredStrip } from './pixel/transit.ts';
import { seedOf } from './pixel/texel.ts';

/** How the site is drawn in first person, or null for the plain look. */
export const viewStyle = (h: Here): CrawlViewStyle | null => h.site.view?.style ?? null;

const TRANSIT_LIGHT: LightView = {
  source: 'lantern',
  reach: 3.5,
  tint: '#bceee8',
  tintOpacity: 0.24,
  flicker: false,
  pool: 0,
};

const ENTRY_DISPLAY: Record<CrawlViewStyle, FurnitureKind> = {
  transit: 'transit-display',
  shop: 'shop-display',
  relay: 'relay-display',
};

const DEVICES: Partial<Record<string, FurnitureKind>> = {
  terminal: 'terminal',
  sentry: 'sentry',
  camera: 'camera',
  safe: 'safe',
  vehicle: 'vehicle',
};

function displayCell(h: Here): string | null {
  if (h.site.view?.entry === undefined || h.crawl.level !== 0) return null;
  const { map } = h;
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const at = { x, y };
      if (map.cell(at) !== 'up') continue;
      const exit = FACINGS.find((side) => map.edge(at, side) !== 'wall');
      return exit ? cellKey(ahead(at, exit)) : null;
    }
  }
  return null;
}

const verticalLines = (q: Quad, values: number[]) =>
  values.map((n) => line(q, n, 0, n, 1)).join('');
const horizontal = (q: Quad, values: number[]) => values.map((n) => line(q, 0, n, 1, n)).join('');

function transitPanel(p: Panel, viewTurn: number): Panel {
  const q = p.quad;
  if (!q) return p;
  const depth = Math.min(16, p.span.near * 4);
  const fill = (light: number) => `hsl(177 13% ${light - depth}%)`;
  const detail = (lines: string, patches = '') => ({ lines, patches });
  switch (p.kind) {
    case 'wall':
      return {
        ...p,
        surface: 'bulkhead',
        fill: fill(46),
        detail: detail(
          verticalLines(q, [0.5]) + horizontal(q, [0.13, 0.9]),
          shape(inset(q, 0, 1, 0.79, 0.86)),
        ),
      };
    case 'floor': {
      const powered = poweredStrip(seedOf(p.seed));
      const stripe = (from: number, to: number) =>
        shape(viewTurn % 2 ? inset(q, 0, 1, from, to) : inset(q, from, to, 0, 1));
      return {
        ...p,
        surface: 'tile',
        surfaceTurn: viewTurn,
        fill: fill(powered ? 42 : 28),
        accent: stripe(0.3, 0.34) + stripe(0.66, 0.7),
        detail: detail(verticalLines(q, [0.25, 0.5, 0.75]) + horizontal(q, [0.25, 0.5, 0.75])),
      };
    }
    case 'ceiling': {
      const powered = poweredStrip(seedOf(p.seed));
      const vertical = viewTurn % 2 === 0;
      const fixture = vertical
        ? inset(q, 0.45, 0.55, 0.25, 0.75)
        : inset(q, 0.25, 0.75, 0.45, 0.55);
      return {
        ...p,
        surface: 'conduit',
        surfaceTurn: viewTurn,
        fill: fill(powered ? 26 : 20),
        detail: detail((vertical ? verticalLines : horizontal)(q, [0.22, 0.78]), shape(fixture)),
        ...(powered ? { accent: shape(fixture) } : {}),
      };
    }
    case 'door':
      return {
        ...p,
        surface: 'utility-door',
        fill: fill(35),
        frame: null,
        leaf: null,
        detail: detail(shape(inset(q, 0.13, 0.87, 0.13, 1)) + line(q, 0.5, 0.13, 0.5, 1)),
        accent: shape(inset(q, 0.7, 0.76, 0.45, 0.54)),
      };
    default:
      // Chrome crawl views have no trap, breach, or magical darkness panels.
      return { ...p, surface: 'steel-stairs', fill: fill(33) };
  }
}

export function crawlView(h: Here): { panels: Panel[]; light: LightView } {
  const style = viewStyle(h);
  const exhibit = displayCell(h);
  const visible = new Set(inSight(h, h.crawl.at, 3).map(cellKey));
  const propAt = (c: Cell): FurnitureKind | null => {
    const key = cellKey(c);
    if (!visible.has(key)) return null;
    if (style && key === exhibit) return ENTRY_DISPLAY[style];
    return (
      liveAt(h, c)
        .filter((f) => f.kind !== 'vehicle' || vehicleParked(h.crawl))
        .map((f) => DEVICES[f.kind])
        .find((kind) => kind !== undefined) ?? null
    );
  };
  const panels = viewPanels(
    h.map,
    h.crawl.at,
    h.crawl.facing,
    (c, side) => h.map.edge(c, side),
    () => null,
    propAt,
  );
  if (!style) return { panels, light: walkLight() };
  const turn = FACINGS.indexOf(h.crawl.facing);
  return style === 'transit'
    ? { panels: panels.map((p) => transitPanel(p, turn)), light: TRANSIT_LIGHT }
    : {
        panels: panels.map((p) => industrialPanel(style, p, turn)),
        light: INDUSTRIAL_LIGHT[style],
      };
}
