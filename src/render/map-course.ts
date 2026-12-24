// The path a party's marker follows over a hex map after a journey, and its pace: shared by the
// overland's traveler and the Chrome rig.

export interface Point {
  x: number;
  y: number;
}

interface Stop {
  cx: number;
  cy: number;
}

/** Each step's end at the shared edge, rounding the hex just left as the roads do (hex-art.ts). */
const bends = (stops: readonly Stop[]) =>
  stops.slice(1).map((b, i) => {
    const a = stops[i] as Stop;
    return { round: i === 0 ? null : a, to: { x: (a.cx + b.cx) / 2, y: (a.cy + b.cy) / 2 } };
  });

/** An SVG path from `first`, through every hex in `stops`, to `end`. */
export function course(stops: readonly Stop[], first: Point, end: Point): string {
  let d = `M${first.x} ${first.y}`;
  for (const { round, to } of bends(stops))
    d += `${round ? `Q${round.cx} ${round.cy} ` : 'L'}${to.x} ${to.y}`;
  return `${d}L${end.x} ${end.y}`;
}

/** Ease into and out of a steady cruising speed: the share of the way covered at `t`, 0 to 1. */
export function distanceAt(t: number): number {
  const ramp = 0.15;
  const speed = 1 / (1 - ramp);
  if (t < ramp) return (speed * t * t) / (2 * ramp);
  if (t > 1 - ramp) return 1 - (speed * (1 - t) * (1 - t)) / (2 * ramp);
  return speed * (t - ramp / 2);
}

/** A point along a course, how far along it lies, and the way the marker faces on reaching it. */
export interface Waypoint extends Point {
  at: number;
  left: boolean;
}

const CURVE_STEPS = 8;
/** How far, in map units, a road may sway across the screen before the marker turns round. */
const SWAY = 10;

/** Which steps along these screen positions face left, turning only for a real change of way. */
function facings(across: readonly number[]): boolean[] {
  const left = across.map(() => false);
  let facing = false;
  let furthest = 0;
  across.forEach((x, i) => {
    const gain = (x - (across[furthest] as number)) * (facing ? -1 : 1);
    if (gain < -SWAY) {
      facing = !facing;
      left.fill(facing, furthest + 1);
    }
    if (gain >= 0 || gain < -SWAY) furthest = i;
  });
  return left;
}

/** The same course as `course`, as short straight steps to measure along. */
export function waypoints(
  stops: readonly Stop[],
  first: Point,
  end: Point,
  westUp: boolean,
): Waypoint[] {
  const line: Point[] = [first];
  for (const { round, to } of bends(stops)) {
    const from = line.at(-1) as Point;
    for (let i = 1; round && i < CURVE_STEPS; i++) {
      const t = i / CURVE_STEPS;
      const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
      line.push({
        x: a * from.x + b * round.cx + c * to.x,
        y: a * from.y + b * round.cy + c * to.y,
      });
    }
    line.push(to);
  }
  line.push(end);
  // West-up, the map's north is the screen's right.
  const left = facings(line.map((p) => (westUp ? -p.y : p.x)));
  let at = 0;
  return line.map((p, i) => {
    const last = line[i - 1] ?? p;
    at += Math.hypot(p.x - last.x, p.y - last.y);
    return { ...p, at, left: left[i] as boolean };
  });
}

/** Where a marker stands `distance` along the way. */
export function pointAt(way: readonly Waypoint[], distance: number): Waypoint {
  const i = way.findIndex((p) => p.at >= distance);
  if (i < 0) return way.at(-1) as Waypoint;
  const b = way[i] as Waypoint;
  const a = way[i - 1];
  if (!a) return b;
  const t = (distance - a.at) / (b.at - a.at);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, at: distance, left: b.left };
}
