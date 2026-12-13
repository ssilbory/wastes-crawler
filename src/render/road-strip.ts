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

export interface StripUnit {
  chip: FieldChip;
  riders: FieldChip[];
  x: number;
  y: number;
}

export interface Strip {
  width: number;
  height: number;
  units: StripUnit[];
}

const heightOf = (u: FieldUnit) => (u.chip.vehicle ? VEHICLE + u.riders.length * RIDER : PERSON);

/** Two columns this far either side of the band's spot, once a band holds three or more. */
const STAGGER = 48;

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
        units.push({ chip: u.chip, riders: u.riders, x, y });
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

/** Each further number from one batch sits this far below the one before. */
export const FLOAT_LINE = 17;

export interface StripFloat extends Float {
  x: number;
  y: number;
  /** Seconds before it rises, so a batch's numbers come one after another. */
  delay: number;
}

export interface StripFx {
  id: string;
  flash: NonNullable<ReturnType<typeof flash>>;
  box: Box;
  floats: StripFloat[];
}

/**
 * The flash and floating numbers (src/render/fight-fx.ts) over a unit's vehicle or figure and
 * each of its riders, relative to the unit; the numbers start just right of the box.
 */
export function unitFx(
  unit: Pick<StripUnit, 'chip' | 'riders'>,
  floats: ReadonlyMap<string, readonly Float[]>,
): StripFx[] {
  const spots = [
    { id: unit.chip.id, box: chipBox(unit.chip), x: 50, y: 26 },
    ...unit.riders.map((r, i) => {
      const box = riderBox(unit.chip, i);
      return { id: r.id, box, x: 56, y: box.y + 11 };
    }),
  ];
  return spots.flatMap(({ id, box, x, y }) => {
    const list = floats.get(id);
    const hit = flash(list);
    if (!list || !hit) return [];
    const placed = list.map((f, i) => ({ ...f, x, y: y + i * FLOAT_LINE, delay: i * 0.25 }));
    return [{ id, flash: hit, box, floats: placed }];
  });
}
