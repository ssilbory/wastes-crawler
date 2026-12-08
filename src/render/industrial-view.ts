import type { CrawlViewStyle } from '../data/schemas/cwn/crawl.ts';
import type { LightView } from './dungeon-light.ts';
import type { Panel } from './dungeon-panel.ts';
import { inset, line, shape, type Quad } from './dungeon-quad.ts';

type IndustrialStyle = Exclude<CrawlViewStyle, 'transit'>;

export const INDUSTRIAL_LIGHT: Record<IndustrialStyle, LightView> = {
  shop: {
    source: 'lantern',
    reach: 3.6,
    tint: '#ffd196',
    tintOpacity: 0.23,
    flicker: false,
    pool: 0,
  },
  relay: {
    source: 'lantern',
    reach: 4.1,
    tint: '#c4daf1',
    tintOpacity: 0.19,
    flicker: false,
    pool: 0,
  },
};

const bars = (q: Quad, values: number[], across: boolean) =>
  values.map((n) => (across ? line(q, 0, n, 1, n) : line(q, n, 0, n, 1))).join('');

function shopPanel(p: Panel, q: Quad, turn: number): Panel {
  switch (p.kind) {
    case 'wall':
      return {
        ...p,
        surface: 'shop-wall',
        fill: '#63594b',
        detail: {
          lines: bars(q, [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875], false),
          patches: '',
        },
        accent: shape(inset(q, 0, 1, 0.61, 0.67)),
        accentColor: '#a57a36',
      };
    case 'floor':
      return {
        ...p,
        surface: 'shop-floor',
        surfaceTurn: turn,
        fill: '#665347',
        detail: { lines: '', patches: shape(inset(q, 0.36, 0.65, 0.34, 0.67)) },
      };
    case 'ceiling':
      return {
        ...p,
        surface: 'shop-ceiling',
        surfaceTurn: turn,
        fill: '#493e33',
        detail: { lines: bars(q, [0.18, 0.82], turn % 2 === 0), patches: '' },
        accent: shape(inset(q, 0.35, 0.65, 0.38, 0.61)),
        accentColor: '#ffd78e',
      };
    case 'door':
      return {
        ...p,
        surface: 'shop-door',
        fill: '#6c4334',
        frame: null,
        leaf: null,
        detail: { lines: bars(q, [0.12, 0.25, 0.38, 0.51, 0.64, 0.77, 0.9], true), patches: '' },
        accent: shape(inset(q, 0.12, 0.88, 0.72, 0.83)),
        accentColor: '#b38b43',
      };
    default:
      return { ...p, surface: 'steel-stairs' };
  }
}

function relayPanel(p: Panel, q: Quad, turn: number): Panel {
  switch (p.kind) {
    case 'wall':
      return {
        ...p,
        surface: 'relay-wall',
        fill: '#98968b',
        detail: {
          lines: bars(q, [0.5], false) + bars(q, [0.09, 0.72, 0.77, 0.82, 0.87], true),
          patches: '',
        },
      };
    case 'floor':
      return {
        ...p,
        surface: 'relay-floor',
        surfaceTurn: turn,
        fill: '#666871',
        detail: { lines: bars(q, [0.5], false) + bars(q, [0.5], true), patches: '' },
      };
    case 'ceiling': {
      const lengthwise = turn % 2 === 0;
      return {
        ...p,
        surface: 'relay-tray',
        surfaceTurn: turn,
        fill: '#565a60',
        detail: { lines: bars(q, [0.43, 0.48, 0.53, 0.58], !lengthwise), patches: '' },
        accent:
          shape(lengthwise ? inset(q, 0.33, 0.37, 0, 1) : inset(q, 0, 1, 0.33, 0.37)) +
          shape(lengthwise ? inset(q, 0.63, 0.67, 0, 1) : inset(q, 0, 1, 0.63, 0.67)),
        accentColor: '#c0bbaa',
      };
    }
    case 'door':
      return {
        ...p,
        surface: 'relay-door',
        fill: '#979990',
        frame: null,
        leaf: null,
        detail: {
          lines: bars(q, [0.12, 0.5, 0.88], false) + bars(q, [0.12, 0.3], true),
          patches: '',
        },
        accent: shape(inset(q, 0.73, 0.81, 0.41, 0.49)),
        accentColor: '#f05c55',
      };
    default:
      return { ...p, surface: 'steel-stairs' };
  }
}

export function industrialPanel(style: IndustrialStyle, panel: Panel, turn: number): Panel {
  if (!panel.quad) return panel;
  return style === 'shop'
    ? shopPanel(panel, panel.quad, turn)
    : relayPanel(panel, panel.quad, turn);
}
