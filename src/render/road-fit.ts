// A road fight's strip (road-strip.ts) fitted to its box on screen: drawn whole where its labels
// stay readable, packed into more columns where it is too tall, and wider than the box, to be
// dragged sideways, where neither will do. Pure.
import { BANDS } from '../rules/cwn/bands.ts';
import type { FieldSide, FieldUnit } from './cwn-field.ts';
import {
  bandName,
  BOTTOM,
  CLOSE_LETTERS,
  floatSide,
  GAP,
  heightOf,
  RIDER,
  RIDER_WIDE,
  riderColumns,
  roadStrip,
  STRIP_WIDTH,
  TOP,
  VEHICLE,
  type Strip,
  type StripUnit,
} from './road-strip.ts';

/** The smallest the strip is drawn, in pixels to a unit, while its labels can still be read. */
export const STRIP_MIN = 0.9;
/** Pixels from the edge of the box within which a unit counts as out of view. */
export const EDGE = 52;
/** The road an empty range band keeps for its name. */
const LANE = 70;

interface Column {
  units: (FieldUnit & { rows: number; y: number })[];
  width: number;
  bottom: number;
}

/** A band's units stacked in as many columns as keep them within `limit`. */
function stack(group: readonly FieldUnit[], limit: number): Column[] {
  const columns: Column[] = [];
  const rows = Math.max(1, Math.floor((limit - VEHICLE) / RIDER));
  for (const u of group) {
    const unit = { ...u, rows };
    const height = heightOf(unit);
    let last = columns.at(-1);
    if (!last || last.bottom + height > TOP + limit) {
      last = { units: [], width: 0, bottom: TOP };
      columns.push(last);
    }
    last.units.push({ ...unit, y: last.bottom });
    last.width = Math.max(last.width, riderColumns(u.riders.length, rows) * RIDER_WIDE + GAP);
    last.bottom += height + GAP;
  }
  return columns;
}

/** The strip packed no taller than `maxHeight`, if each unit alone fits, and as long as it takes. */
export function packedStrip(party: FieldSide, enemy: FieldSide, maxHeight: number): Strip {
  const limit = maxHeight - TOP - BOTTOM;
  const lanes = [
    ...[...BANDS].reverse().map((band) => ({ side: 'enemy' as const, band, list: enemy[band] })),
    ...BANDS.map((band) => ({ side: 'party' as const, band, list: party[band] })),
  ].map((lane) => {
    const columns = stack(lane.list, limit);
    return {
      ...lane,
      columns,
      needs: Math.max(
        LANE,
        columns.reduce((n, c) => n + c.width, 0),
      ),
    };
  });
  const needed = lanes.reduce((n, l) => n + l.needs, 0);
  const width = Math.max(STRIP_WIDTH, needed);
  const spare = (width - needed) / lanes.length;
  const units: StripUnit[] = [];
  const bands: Strip['bands'] = [];
  let tallest = TOP + VEHICLE;
  let left = 0;
  for (const { side, band, columns, needs } of lanes) {
    let x = left + (needs + spare - columns.reduce((n, c) => n + c.width, 0)) / 2;
    for (const c of columns) {
      const middle = x + c.width / 2;
      for (const { chip, riders, rows, y } of c.units)
        units.push({
          chip,
          riders,
          rows,
          x: middle,
          y,
          floatSide: floatSide(side, middle, null, width),
        });
      x += c.width;
      tallest = Math.max(tallest, c.bottom - GAP);
    }
    // Both sides' melee lanes meet in the middle and share one name.
    if (band !== 'melee') bands.push({ text: bandName(side, band), x: left + (needs + spare) / 2 });
    else if (side === 'party') bands.push({ text: bandName(side, band), x: left });
    left += needs + spare;
  }
  return { width, height: tallest + BOTTOM, units, bands, letters: CLOSE_LETTERS };
}

/** The strip for a box on screen, and how many pixels to draw a unit of it. */
export function fitStrip(
  party: FieldSide,
  enemy: FieldSide,
  box: { width: number; height: number } | null,
): { strip: Strip; scale: number } {
  const whole = roadStrip(party, enemy);
  if (!box || box.height <= 0) return { strip: whole, scale: 1 };
  const across = box.width / STRIP_WIDTH;
  const scale = Math.min(across >= STRIP_MIN ? across : 1, box.height / whole.height);
  if (scale >= STRIP_MIN) return { strip: whole, scale };
  const strip = packedStrip(party, enemy, box.height / STRIP_MIN);
  return { strip, scale: Math.min(STRIP_MIN, box.height / strip.height) };
}

/** A place along the road, kept by the unit nearest it as the strip is drawn afresh. */
export interface Place {
  id: string | null;
  /** How far past that unit, or along the strip if there was none. */
  past: number;
}

export function placeAt(strip: Strip, x: number): Place {
  const [near] = [...strip.units].sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x));
  return near ? { id: near.chip.id, past: x - near.x } : { id: null, past: x };
}

/** Where that place is now; null if its unit has left the road. */
export function xOf(strip: Strip, place: Place): number | null {
  if (place.id === null) return place.past;
  const unit = strip.units.find((u) => u.chip.id === place.id);
  return unit ? unit.x + place.past : null;
}

/** Pixels a unit needs from its middle to the edge of the box, all its riders' columns included. */
const clearOf = (u: StripUnit, scale: number) =>
  EDGE + ((riderColumns(u.riders.length, u.rows) - 1) * RIDER_WIDE * scale) / 2;

/**
 * Where along the strip a box `width` pixels wide is centred as a fight opens: between `from` and
 * the nearest foe still up, or, where they don't both fit, with that foe at its edge.
 */
export function openingX(strip: Strip, from: StripUnit, width: number, scale: number): number {
  const [foe] = strip.units
    .filter((u) => u.chip.side === 'enemy' && [u.chip, ...u.riders].some((c) => !c.out))
    .sort((a, b) => Math.abs(a.x - from.x) - Math.abs(b.x - from.x));
  if (!foe) return from.x;
  const toward = Math.sign(from.x - foe.x);
  const beyond = clearOf(foe, scale);
  const span = beyond + Math.abs(from.x - foe.x) * scale + clearOf(from, scale);
  return foe.x + (toward * (Math.min(span, width) / 2 - beyond)) / scale;
}
