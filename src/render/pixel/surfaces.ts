// The textures a panel's `surface` names in place of its kind's: the Chrome Wastes crawl sites'
// (transit.ts, industrial.ts) and the styled dungeons' (style-walls.ts, style-flats.ts).
import type { DungeonViewStyle } from '../../data/schemas/index.ts';
import type { Panel, StyleSurface } from '../dungeon-panel.ts';
import { stairs } from './floors.ts';
import {
  relayDoor,
  relayFloor,
  relayTray,
  relayWall,
  shopCeiling,
  shopDoor,
  shopFloor,
  shopWall,
} from './industrial.ts';
import { MAT } from './palette.ts';
import * as flats from './style-flats.ts';
import * as walls from './style-walls.ts';
import { seedOf } from './texel.ts';
import { bulkhead, conduit, tile, utilityDoor } from './transit.ts';
import { door } from './walls.ts';

export type Texture = (u: number, v: number, seed: number, kind: Panel['kind']) => number;
type Plain = (u: number, v: number, seed: number) => number;

const LOOKS: Record<
  DungeonViewStyle,
  { masonry: Plain; wall: Plain; floor: Plain; ceiling: Plain }
> = {
  crypt: {
    masonry: walls.cryptMasonry,
    wall: walls.cryptWall,
    floor: flats.cryptFloor,
    ceiling: flats.cryptCeiling,
  },
  keep: {
    masonry: walls.keepMasonry,
    wall: walls.keepWall,
    floor: flats.keepFloor,
    ceiling: flats.keepCeiling,
  },
  waterworks: {
    masonry: walls.waterMasonry,
    wall: walls.waterWall,
    floor: flats.waterFloor,
    ceiling: flats.waterCeiling,
  },
  mine: {
    masonry: walls.mineMasonry,
    wall: walls.mineWall,
    floor: flats.mineFloor,
    ceiling: flats.mineCeiling,
  },
  library: {
    masonry: walls.libraryMasonry,
    wall: walls.libraryWall,
    floor: flats.libraryFloor,
    ceiling: flats.libraryCeiling,
  },
  shrine: {
    masonry: walls.shrineMasonry,
    wall: walls.shrineWall,
    floor: flats.shrineFloor,
    ceiling: flats.shrineCeiling,
  },
};

/** Each look's four surfaces; a door's leaf is the plain one, set in the look's masonry. */
const STYLED = (() => {
  const out: Partial<Record<StyleSurface, Texture>> = {};
  for (const style of Object.keys(LOOKS) as DungeonViewStyle[]) {
    const look = LOOKS[style];
    out[`${style}-wall`] = look.wall;
    out[`${style}-floor`] = look.floor;
    out[`${style}-ceiling`] = look.ceiling;
    out[`${style}-door`] = (u, v, seed) => door(u, v, seed, look.masonry);
  }
  return out as Record<StyleSurface, Texture>;
})();

export const SITE_TEXTURES: Record<NonNullable<Panel['surface']>, Texture> = {
  ...STYLED,
  bulkhead,
  tile,
  'utility-door': utilityDoor,
  conduit,
  'shop-wall': shopWall,
  'shop-floor': shopFloor,
  'shop-ceiling': shopCeiling,
  'shop-door': shopDoor,
  'relay-wall': relayWall,
  'relay-floor': relayFloor,
  'relay-tray': relayTray,
  'relay-door': relayDoor,
  'steel-stairs': (u, v, seed, kind) => stairs(u, v, seed, kind === 'up', MAT.steel),
};

/**
 * A panel's texture seed. A crawl site's surfaces share their cell's, as its strips, floor pools,
 * and wall wash share the cell's power; a styled dungeon's keep the side, so a cell's walls differ.
 */
export function surfaceSeed(p: Panel): number {
  const cellOnly = p.surface !== undefined && !(p.surface in STYLED);
  return seedOf(cellOnly ? (p.seed.split(':', 1)[0] as string) : p.seed);
}
