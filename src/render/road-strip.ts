// A road fight on screen (Sam's ask, 2026-11-29): the chase strip's road (chase-view.ts) with
// every vehicle, and anyone on foot, placed by range band (Driving for range), the crew in front
// and the foes behind, all heading right. Riders are listed under their vehicle.
import { BANDS, type Band } from '../rules/cwn/bands.ts';
import type { FieldChip, FieldSide, FieldUnit } from './cwn-field.ts';
import { flash, type Float } from './fight-fx.ts';

export const STRIP_WIDTH = 1000;
/** Where each band sits along the road, by side: the further apart, the longer the gap. */
export const STRIP_X: Record<'party' | 'enemy', Record<Band, number>> = {
  party: { melee: 535, close: 625, far: 775, extreme: 925 },
  enemy: { melee: 465, close: 375, far: 225, extreme: 75 },
};
const TOP = 30;
const BOTTOM = 14;
const GAP = 8;
/** A vehicle's height before its riders, each rider's line, and someone on foot. */
const VEHICLE = 82;
const RIDER = 15;
const PERSON = 66;

/** Which side of a unit its floating numbers go. */
export type FloatSide = 'left' | 'right';

export interface StripUnit {
  chip: FieldChip;
  riders: FieldChip[];
  x: number;
  y: number;
  floatSide: FloatSide;
}

export interface Strip {
  width: number;
  height: number;
  units: StripUnit[];
}

const heightOf = (u: Pick<FieldUnit, 'chip' | 'riders'>) =>
  u.chip.vehicle ? VEHICLE + u.riders.length * RIDER : PERSON;

/** Two columns this far either side of the band's spot, once a band holds three or more. */
const STAGGER = 48;

/** How far a unit's floating numbers start from its middle. */
export const FLOAT_X = 56;
/** The road a floating number needs beside its start; "-12 Shock", the widest, fits. */
export const FLOAT_ROOM = 90;

/**
 * Away from the other side (the crew right, the foes left), or outward from the other column,
 * unless that runs off the road's end.
 */
function floatSide(side: 'party' | 'enemy', x: number, col: number | null): FloatSide {
  const want = col === null ? (side === 'party' ? 'right' : 'left') : col ? 'right' : 'left';
  if (want === 'right' && x + FLOAT_X + FLOAT_ROOM > STRIP_WIDTH) return 'left';
  if (want === 'left' && x - FLOAT_X - FLOAT_ROOM < 0) return 'right';
  return want;
}

/**
 * Lays both sides out: each band's units down the road at that band's spot, zig-zagging in two
 * columns, half a unit apart, once there are three or more.
 */
export function roadStrip(party: FieldSide, enemy: FieldSide): Strip {
  const units: StripUnit[] = [];
  let tallest = TOP;
  for (const [side, list] of [
    ['party', party],
    ['enemy', enemy],
  ] as const) {
    for (const band of BANDS) {
      const group = list[band];
      const zig = group.length > 2;
      const bottoms = [TOP, TOP];
      group.forEach((u, i) => {
        const col = zig ? i % 2 : 0;
        // The second column starts half the first's unit lower, so labels don't meet.
        const y = Math.max(
          bottoms[col] as number,
          zig && col === 1 && i === 1 ? TOP + heightOf(u) / 2 : TOP,
        );
        const x = STRIP_X[side][band] + (zig ? (col === 0 ? -STAGGER : STAGGER) : 0);
        const facing = floatSide(side, x, zig ? col : null);
        units.push({ chip: u.chip, riders: u.riders, x, y, floatSide: facing });
        bottoms[col] = y + heightOf(u) + GAP;
        tallest = Math.max(tallest, bottoms[col] as number);
      });
    }
  }
  return { width: STRIP_WIDTH, height: Math.max(tallest, TOP + VEHICLE) + BOTTOM, units };
}

/** Where a unit's vehicle or figure stands, down from the unit's top. */
export const unitBase = (chip: FieldChip): number => (chip.vehicle ? 54 : 42);

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The box around a unit's vehicle or figure, relative to the unit. */
export const chipBox = (chip: FieldChip): Box => ({
  x: -48,
  y: 0,
  width: 96,
  height: unitBase(chip) + 12,
});

/** The line of a vehicle's `i`th rider, relative to the unit. */
export const riderBox = (chip: FieldChip, i: number): Box => ({
  x: -48,
  y: unitBase(chip) + 25 + i * RIDER,
  width: 96,
  height: 14,
});

/** Each further number in a unit's column sits at least this far below the one before. */
export const FLOAT_LINE = 17;
/** The highest a number's baseline sits, down from the unit's top. */
export const FLOAT_TOP = 14;

export interface StripFloat extends Float {
  x: number;
  y: number;
  anchor: 'start' | 'end';
  /** Seconds before it rises, so a batch's numbers come one after another. */
  delay: number;
}

export interface StripFx {
  id: string;
  flash: NonNullable<ReturnType<typeof flash>>;
  box: Box;
  floats: StripFloat[];
}

/** Drops the oldest number from the longest list until no more than `room` are left. */
function trim(lists: readonly (readonly Float[])[], room: number): Float[][] {
  const keep = lists.map((l) => l.length);
  for (let total = keep.reduce((a, b) => a + b, 0); total > room; total -= 1) {
    const most = keep.indexOf(Math.max(...keep));
    keep[most] = (keep[most] as number) - 1;
  }
  return lists.map((l, i) => l.slice(l.length - (keep[i] as number)));
}

/**
 * The flash and floating numbers (src/render/fight-fx.ts) over a unit's vehicle or figure and
 * each of its riders, relative to the unit. The numbers make one column on the unit's float
 * side, each as near its own line as the column allows, kept within the unit's height.
 */
export function unitFx(
  unit: Pick<StripUnit, 'chip' | 'riders' | 'floatSide'>,
  floats: ReadonlyMap<string, readonly Float[]>,
): StripFx[] {
  const spots = [
    { id: unit.chip.id, box: chipBox(unit.chip), y: 26 },
    ...unit.riders.map((r, i) => {
      const box = riderBox(unit.chip, i);
      return { id: r.id, box, y: box.y + 11 };
    }),
  ].flatMap((s) => {
    const list = floats.get(s.id);
    const hit = flash(list);
    return list && hit ? [{ ...s, list, hit }] : [];
  });
  const bottom = heightOf(unit);
  const lists = trim(
    spots.map((s) => s.list),
    Math.floor((bottom - FLOAT_TOP) / FLOAT_LINE) + 1,
  );
  const column = spots.flatMap((s, i) =>
    (lists[i] as Float[]).map((f, j) => ({ i, f, delay: j * 0.25, y: s.y })),
  );
  // Down the column, each number at its own line or just below the last; then up from the bottom.
  let last = -Infinity;
  for (const c of column) last = c.y = Math.max(c.y, last + FLOAT_LINE);
  last = bottom + FLOAT_LINE;
  for (const c of [...column].reverse()) last = c.y = Math.min(c.y, last - FLOAT_LINE);
  const right = unit.floatSide === 'right';
  return spots.map(({ id, box, hit }, i) => ({
    id,
    flash: hit,
    box,
    floats: column
      .filter((c) => c.i === i)
      .map(({ f, delay, y }) => ({
        ...f,
        x: right ? FLOAT_X : -FLOAT_X,
        y,
        anchor: right ? ('start' as const) : ('end' as const),
        delay,
      })),
  }));
}
