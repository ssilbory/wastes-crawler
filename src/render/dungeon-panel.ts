// One surface of the first-person view as drawing data, and how it is shaded (docs/plan.md, Phase
// 7; docs/presentation-plan.md, V1). The view builds these in dungeon-view.ts.
import type { DungeonViewStyle } from '../data/schemas/index.ts';
import type { Breach, Detail, Quad } from './dungeon-detail.ts';
import type { Span } from './dungeon-geometry.ts';
import type { FurnitureArt } from './furniture-art.ts';
import type { Occupant, Placed } from './dungeon-occupants.ts';
import type { TrapArt } from './trap-art.ts';

export interface Panel {
  key: string;
  kind:
    | 'wall'
    | 'door'
    | 'dug'
    | 'up'
    | 'down'
    | 'trap'
    | 'floor'
    | 'ceiling'
    | 'furniture'
    | 'darkness'
    | 'occupant';
  /** Surface textures for Chrome Wastes crawl sites and styled dungeons (style-view.ts). */
  surface?:
    | StyleSurface
    | 'bulkhead'
    | 'tile'
    | 'utility-door'
    | 'conduit'
    | 'steel-stairs'
    | 'shop-wall'
    | 'shop-floor'
    | 'shop-ceiling'
    | 'shop-door'
    | 'relay-wall'
    | 'relay-floor'
    | 'relay-tray'
    | 'relay-door';
  /** View rotation in quarter turns for world-aligned floors and ceilings. */
  surfaceTurn?: number;
  /** Reverse the texture across a wall without reversing its depth. */
  surfaceFlipX?: boolean;
  /** Paint, a strip light, or a door indicator in the smooth-shapes view. */
  accent?: string;
  accentColor?: string;
  /** Coloured details over the main surface, shaded with the panel. */
  trim?: { color: string; path: string }[];
  /** SVG polygon points. */
  points: string;
  /**
   * The same corners unrounded (top-left, top-right, bottom-right, bottom-left) for the pixel
   * view's textures (src/render/pixel/); null for furniture and occupants, which are figures.
   */
  quad: Quad | null;
  /** Keys the panel's texture to its cell and side, so it stays put between steps. */
  seed: string;
  /** A door's leaf inside the panel, or null. */
  frame: string | null;
  fill: string;
  /** Stone, flagstones, or treads drawn over the panel. */
  detail: Detail;
  /** The hole torn through a dug wall, for a wall opened by magic. */
  breach: Breach | null;
  /** A known trap's plate, chalk, and marks, for a trap. */
  trap: TrapArt | null;
  /** The door leaf's fill and planks, for a door. */
  leaf: { fill: string; detail: Detail } | null;
  /** Who or what stands in a cell, for an occupant (dungeon-occupants.ts). */
  occupant?: { kind: Occupant['kind']; title: string; pieces: Placed[] };
  /** What stands on a floor cell, for furniture (furniture-art.ts). */
  furniture?: FurnitureArt;
  /**
   * How far the panel runs from the party, in view planes (0 is the party's own cell edge), and
   * the midpoints of its near and far edges, so the light can fade along it.
   */
  span: Span;
}

/** A styled dungeon's wall, floor, ceiling, or wall round a door. */
export type StyleSurface = `${DungeonViewStyle}-${'wall' | 'floor' | 'ceiling' | 'door'}`;

/** How lit a face is before the light falls off: side walls darker, a step darker with distance. */
export const lightness = (depth: number, side: boolean): number =>
  Math.max(20, (side ? 48 : 58) - depth * 5);

/**
 * Surface shading: side walls darker than walls faced head on, and a gentle step darker with
 * distance. The light's falloff (dungeon-light.ts) does the rest, so this never reaches black.
 */
export function shade(kind: Panel['kind'], depth: number, side: boolean): string {
  const light = lightness(depth, side);
  if (kind === 'trap') return `hsl(34 12% ${light - 16}%)`;
  if (kind === 'door') return `hsl(26 38% ${light - 18}%)`;
  if (kind === 'wall') return `hsl(32 10% ${light}%)`;
  if (kind === 'floor') return `hsl(30 14% ${light - 20}%)`;
  if (kind === 'ceiling') return `hsl(220 6% ${light - 32}%)`;
  return `hsl(42 30% ${light - 14}%)`;
}
