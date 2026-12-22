// Styled dungeons' first-person look (docs/presentation-plan.md, Dungeon looks): a dungeon's `view`
// style restyles its walls, floors, ceilings, and the wall round each door, in both graphics modes.
// Traps, dug holes, darkness, stairs, occupants, and the light stay as dungeonView draws
// them. The pixel textures are in pixel/style-walls.ts and pixel/style-flats.ts.
import type { EdgeKind } from '../data/dungeon-map.ts';
import type { DungeonViewStyle } from '../data/schemas/index.ts';
import type { GameData } from '../game/character/context.ts';
import { dungeonOf } from '../game/dungeon/levels.ts';
import { knownEdges } from '../game/dungeon/secrets.ts';
import type { World } from '../game/world/types.ts';
import { FACINGS, type Cell, type Facing } from '../rules/grid.ts';
import { lightness, type Panel } from './dungeon-panel.ts';
import { dungeonView } from './dungeon-view.ts';
import { CRYPT_BONES } from './furniture-art.ts';
import { FLAT_ART, turned } from './style-flat-art.ts';
import type { Art } from './style-art.ts';
import { WALL_ART } from './style-wall-art.ts';

/** Hue, saturation, and lightness against the plain wall's, of a look's fills. */
type Tone = readonly [number, number, number];

const TONES: Record<DungeonViewStyle, { wall: Tone; floor: Tone; ceiling: Tone }> = {
  crypt: { wall: [40, 12, 6], floor: [36, 10, -14], ceiling: [220, 5, -28] },
  keep: { wall: [30, 9, 0], floor: [26, 30, -18], ceiling: [24, 22, -30] },
  waterworks: { wall: [195, 12, -6], floor: [190, 12, -20], ceiling: [190, 10, -32] },
  mine: { wall: [26, 20, -12], floor: [26, 30, -22], ceiling: [28, 14, -34] },
  library: { wall: [22, 32, -14], floor: [24, 30, -16], ceiling: [20, 30, -30] },
  shrine: { wall: [36, 26, 0], floor: [34, 18, -16], ceiling: [30, 16, -28] },
};

/** A panel's fill in a tone, as lit as the plain view's at the same depth and angle. */
function fill(p: Panel, [h, s, dl]: Tone): string {
  const side = p.span.near !== p.span.far;
  // A face square to the view sits on the plane past its cell, a floor on its own cell's.
  const flat = p.kind === 'floor' || p.kind === 'ceiling';
  const depth = side || flat ? p.span.near : p.span.near - 1;
  return `hsl(${h} ${s}% ${lightness(depth, side && !flat) + dl}%)`;
}

const paint = (p: Panel, art: Art): Panel => ({
  ...p,
  detail: art.detail,
  ...(art.accent ? { accent: art.accent, accentColor: art.accentColor } : {}),
});

/** A panel in a look; one the look leaves alone comes back as it was. */
export function stylePanel(style: DungeonViewStyle, p: Panel, turn: number): Panel {
  const q = p.quad;
  const tone = TONES[style];
  if (style === 'crypt' && p.furniture?.kind === 'bones')
    return { ...p, fill: '#cfbd98', furniture: { ...p.furniture, parts: CRYPT_BONES } };
  if (!q) return p;
  switch (p.kind) {
    case 'wall': {
      // On the right the near edge comes first, but the niches start at the far edge.
      const flip = style === 'crypt' && q[0][0] > q[1][0];
      const art = WALL_ART[style].wall(flip ? [q[1], q[0], q[3], q[2]] : q, p.seed);
      return {
        ...paint(p, art),
        ...(flip ? { surfaceFlipX: true } : {}),
        surface: `${style}-wall`,
        fill: fill(p, tone.wall),
      };
    }
    case 'door':
      return {
        ...paint(p, WALL_ART[style].masonry(q, p.seed)),
        surface: `${style}-door`,
        fill: fill(p, tone.wall),
      };
    case 'floor':
    case 'ceiling':
      return {
        ...paint(p, FLAT_ART[style][p.kind](turned(q, turn), p.seed, turn)),
        surface: `${style}-${p.kind}`,
        surfaceTurn: turn,
        fill: fill(p, tone[p.kind]),
      };
    default:
      return p;
  }
}

/**
 * A quarter turn for a floor or ceiling in a corridor running east and west, so a channel, a runner,
 * or boards run along it; 0 elsewhere, rooms included. Doors count as open. `edge` gives the edges
 * as the party knows them (knownEdges), so a found secret door and a dug wall open the way.
 */
export function grainTurn(edge: (c: Cell, side: Facing) => EdgeKind, seed: string): number {
  const [x, y] = seed.split(',').map(Number) as [number, number];
  const shut = (side: Facing) => ['wall', 'secret'].includes(edge({ x, y }, side));
  return shut('n') && shut('s') && !(shut('e') && shut('w')) ? 1 : 0;
}

/** The panels in a look, seen facing `facing`; `grain` turns a cell's floor and ceiling. */
export function stylePanels(
  style: DungeonViewStyle,
  panels: Panel[],
  facing: Facing,
  grain: (seed: string) => number = () => 0,
): Panel[] {
  const turn = FACINGS.indexOf(facing);
  return panels.map((p) =>
    stylePanel(
      style,
      p,
      p.kind === 'floor' || p.kind === 'ceiling' ? (turn + grain(p.seed)) % 4 : turn,
    ),
  );
}

/** dungeonView in the dungeon's look; a dungeon without one is drawn plain. */
export function styledView(w: World, data: GameData): Panel[] {
  const panels = dungeonView(w, data);
  const s = w.dungeon;
  const style = s && dungeonOf(data, s.dungeon).view?.style;
  if (!style) return panels;
  const known = knownEdges(w, data);
  return stylePanels(style, panels, s.facing, (seed) => grainTurn(known, seed));
}
