// How the overland map plays back a finished journey (docs/presentation-plan.md, F6b): where the
// traveler stands at each moment and the dotted trail behind. Presentation only: the journey has
// already happened and been saved.
import { MarkerFigureSchema } from '../data/schemas/index.ts';
import { partyArt, placeIcons, type HexCell } from './hex-view.ts';
import { ICONS, widthOf } from './pixel/bitmaps.ts';
import { UNIT } from './pixel/hexgrid.ts';
import { distanceAt, pointAt, waypoints, type Point, type Waypoint } from './map-course.ts';

const MOVE_MAX = 1000;
/** Leaves room for a frame's wait at each end, so a trip is over within 1500 ms of the order. */
export const TRAIL_FADE = 460;
const BOB_MS = 125;
const MARKERS = (['foot', 'coach', ...MarkerFigureSchema.options] as const).map(partyArt);
/** How far the widest marker, a pixel sprite in its outline, reaches from its middle. */
export const MARKER_REACH = UNIT * (1 + Math.max(...MARKERS.map((art) => widthOf(ICONS[art]))) / 2);

/** How long the traveler takes to pass through this many hexes. */
export const travelTime = (steps: number): number => Math.min(MOVE_MAX, 180 + 140 * steps);

/** Where the party's marker stands on a hex, beside any landmark there, in map units. */
export function markerSpot(cell: HexCell, size: number, westUp: boolean): Point {
  const icons = placeIcons({ ...cell, party: true });
  const { dx, dy } = icons.at(-1) as (typeof icons)[number];
  return westUp
    ? { x: cell.cx + dy * size, y: cell.cy - dx * size }
    : { x: cell.cx + dx * size, y: cell.cy + dy * size };
}

export interface Voyage {
  /** The hexes passed through, from the start to the stop. */
  stops: HexCell[];
  way: Waypoint[];
  length: number;
  move: number;
}

export function voyage(
  cells: readonly HexCell[],
  path: readonly { col: number; row: number }[],
  size: number,
  westUp: boolean,
): Voyage {
  const stops = path.map((h) => cells.find((c) => c.col === h.col && c.row === h.row) as HexCell);
  const spot = (c: HexCell | undefined) => markerSpot(c as HexCell, size, westUp);
  const way = waypoints(stops, spot(stops[0]), spot(stops.at(-1)), westUp);
  return {
    stops,
    way,
    length: (way.at(-1) as Waypoint).at,
    move: travelTime(stops.length - 1),
  };
}

export interface Step extends Waypoint {
  /** How far off the ground the step lifts the marker, 0 to 1. */
  lift: number;
}

/** The traveler `ms` after setting off; from the stop on, it stands as the settled marker does. */
export function travelerAt(v: Voyage, ms: number): Step {
  const t = Math.min(1, ms / v.move);
  const share = distanceAt(t);
  const p = pointAt(v.way, share * v.length);
  if (t === 1) return { ...p, left: false, lift: 0 };
  const bobs = Math.min(2 * (v.stops.length - 1), Math.round(v.move / BOB_MS));
  return { ...p, lift: Math.abs(Math.sin(Math.PI * bobs * share)) };
}

/** Evenly spaced dots along the way, skipping any that would crowd ground already dotted. */
export function trailDots(way: readonly Waypoint[], gap: number): Waypoint[] {
  const dots: Waypoint[] = [];
  const end = (way.at(-1) as Waypoint).at;
  for (let at = gap / 2; at < end; at += gap) {
    const p = pointAt(way, at);
    if (dots.every((d) => Math.hypot(d.x - p.x, d.y - p.y) > gap * 0.75)) dots.push(p);
  }
  return dots;
}
