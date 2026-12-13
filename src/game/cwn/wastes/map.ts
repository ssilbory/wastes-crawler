// Reading a Chrome Wastes map (data/content/chrome/wastes.json): terrain, highways, danger, sites,
// exits, and the quickest drive between two hexes.
import type { WastesContent, WastesMap } from '../../../data/schemas/cwn/index.ts';
import { distance, hexKey, neighbors, type Hex } from '../../../rules/hex.ts';
import { hexSteps } from '../../../rules/cwn/wastes.ts';

export type Danger = 'road' | 'ordinary' | 'dangerous';
const DANGER: Record<string, Danger> = { '=': 'road', '.': 'ordinary', '!': 'dangerous' };

export interface WastesView {
  map: WastesMap;
  width: number;
  height: number;
  inside(h: Hex): boolean;
  terrain(h: Hex): WastesContent['terrains'][number];
  passable(h: Hex): boolean;
  danger(h: Hex): Danger;
  site(h: Hex): WastesMap['sites'][number] | null;
  exit(h: Hex): WastesMap['exits'][number] | null;
}

export function viewOf(content: WastesContent, mapId: string): WastesView {
  const map = content.maps.find((m) => m.id === mapId);
  if (!map) throw new Error(`unknown map ${mapId}`);
  const width = (map.terrain[0] as string).length;
  const height = map.terrain.length;
  const inside = (h: Hex) => h.col >= 0 && h.row >= 0 && h.col < width && h.row < height;
  const terrain = (h: Hex) => {
    const glyph = (map.terrain[h.row] as string)[h.col] as string;
    return content.terrains.find((t) => t.glyph === glyph) as WastesContent['terrains'][number];
  };
  return {
    map,
    width,
    height,
    inside,
    terrain,
    passable: (h) => inside(h) && terrain(h).passable,
    danger: (h) => DANGER[(map.overlay[h.row] as string)[h.col] as string] as Danger,
    site: (h) => map.sites.find((s) => s.col === h.col && s.row === h.row) ?? null,
    exit: (h) => map.exits.find((e) => e.col === h.col && e.row === h.row) ?? null,
  };
}

/** Hexes on the map within `radius` of a hex, itself included: what's seen from the rig. */
export function around(view: WastesView, h: Hex, radius = 1): Hex[] {
  const out: Hex[] = [];
  for (let row = h.row - radius - 1; row <= h.row + radius + 1; row++) {
    for (let col = h.col - radius; col <= h.col + radius; col++) {
      const at = { col, row };
      if (view.inside(at) && distance(at, h) <= radius) out.push(at);
    }
  }
  return out;
}

/** The quickest drive from one hex to another in eighths of a day, or null if there's no way. */
export function route(
  view: WastesView,
  from: Hex,
  to: Hex,
  travel: WastesContent['travel'],
): Hex[] | null {
  if (!view.passable(to)) return null;
  const best = new Map<string, { cost: number; prev: Hex | null; hex: Hex }>([
    [hexKey(from), { cost: 0, prev: null, hex: from }],
  ]);
  const open: Hex[] = [from];
  while (open.length > 0) {
    open.sort(
      (a, b) =>
        (best.get(hexKey(a))?.cost as number) - (best.get(hexKey(b))?.cost as number) ||
        distance(a, to) - distance(b, to),
    );
    const here = open.shift() as Hex;
    if (hexKey(here) === hexKey(to)) break;
    const cost = best.get(hexKey(here))?.cost as number;
    for (const next of neighbors(here).filter(view.passable)) {
      const step = cost + hexSteps(view.danger(next) === 'road', travel);
      const known = best.get(hexKey(next));
      if (!known || step < known.cost) {
        best.set(hexKey(next), { cost: step, prev: here, hex: next });
        open.push(next);
      }
    }
  }
  if (!best.has(hexKey(to))) return null;
  const path: Hex[] = [];
  for (
    let at: Hex | null = to;
    at && hexKey(at) !== hexKey(from);
    at = (best.get(hexKey(at)) as { prev: Hex | null }).prev
  ) {
    path.unshift(at);
  }
  return path;
}

/** Eighths of a day the quickest drive takes from a hex to every hex it can reach, by hex key. */
export function stepsFrom(
  view: WastesView,
  from: Hex,
  travel: WastesContent['travel'],
): Map<string, number> {
  const done = new Map<string, number>();
  const open = new Map<string, { hex: Hex; cost: number }>([
    [hexKey(from), { hex: from, cost: 0 }],
  ]);
  while (open.size > 0) {
    let here: { hex: Hex; cost: number } | null = null;
    for (const o of open.values()) if (!here || o.cost < here.cost) here = o;
    const { hex, cost } = here as { hex: Hex; cost: number };
    open.delete(hexKey(hex));
    done.set(hexKey(hex), cost);
    for (const next of neighbors(hex).filter(view.passable)) {
      const key = hexKey(next);
      if (done.has(key)) continue;
      const step = cost + hexSteps(view.danger(next) === 'road', travel);
      if (step < (open.get(key)?.cost ?? Infinity)) open.set(key, { hex: next, cost: step });
    }
  }
  return done;
}
