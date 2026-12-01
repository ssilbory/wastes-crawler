// Chrome crawl drawing data. A site's entry display is scenery inside the way in.
import { inSight, liveAt, type Here } from '../game/cwn/crawl/levels.ts';
import { ahead, cellKey, FACINGS, type Cell } from '../rules/grid.ts';
import { inset, line, shape, type Quad } from './dungeon-quad.ts';
import { walkLight, type LightView } from './dungeon-light.ts';
import { viewPanels, type Panel } from './dungeon-view.ts';
import type { FurnitureKind } from './furniture-art.ts';

/** How the site is drawn in first person, or null for the plain look. */
export const viewStyle = (h: Here): 'transit' | null => h.site.view?.style ?? null;

const TRANSIT_LIGHT: LightView = {
  source: 'lantern',
  reach: 3.5,
  tint: '#bceee8',
  tintOpacity: 0.24,
  flicker: false,
  pool: 0.12,
};

const DEVICES: Partial<Record<string, FurnitureKind>> = {
  terminal: 'terminal',
  sentry: 'sentry',
  camera: 'camera',
  safe: 'safe',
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

const vertical = (q: Quad, values: number[]) => values.map((n) => line(q, n, 0, n, 1)).join('');
const horizontal = (q: Quad, values: number[]) => values.map((n) => line(q, 0, n, 1, n)).join('');

function transitPanel(p: Panel): Panel {
  const q = p.quad;
  if (!q) return p;
  const depth = Math.min(16, p.span.near * 4);
  const fill = (light: number) => `hsl(181 15% ${light - depth}%)`;
  const detail = (lines: string, patches = '') => ({ lines, patches });
  switch (p.kind) {
    case 'wall':
      return {
        ...p,
        surface: 'bulkhead',
        fill: fill(46),
        detail: detail(
          vertical(q, [0.5]) + horizontal(q, [0.13, 0.9]),
          shape(inset(q, 0, 1, 0.79, 0.86)),
        ),
      };
    case 'floor':
      return {
        ...p,
        surface: 'tile',
        fill: fill(40),
        detail: detail(vertical(q, [0.25, 0.5, 0.75]) + horizontal(q, [0.25, 0.5, 0.75])),
      };
    case 'ceiling':
      return {
        ...p,
        surface: 'conduit',
        fill: fill(28),
        detail: detail(vertical(q, [0.22, 0.78])),
        accent: shape(inset(q, 0.46, 0.54, 0.18, 0.78)),
      };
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
      return p;
  }
}

export function crawlView(h: Here): { panels: Panel[]; light: LightView } {
  const transit = viewStyle(h) === 'transit';
  const exhibit = displayCell(h);
  const visible = new Set(inSight(h, h.crawl.at, 3).map(cellKey));
  const propAt = (c: Cell): FurnitureKind | null => {
    const key = cellKey(c);
    if (!visible.has(key)) return null;
    if (key === exhibit) return 'transit-display';
    return (
      liveAt(h, c)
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
  return transit
    ? { panels: panels.map(transitPanel), light: TRANSIT_LIGHT }
    : { panels, light: walkLight() };
}
