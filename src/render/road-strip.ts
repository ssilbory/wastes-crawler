// A road fight on screen (Sam's ask, 2026-11-29): the chase strip's road (chase-view.ts) with
// every vehicle, and anyone on foot, placed by range band (Driving for range), the crew in front
// and the foes behind, all heading right. Riders are listed under their vehicle.
import { BANDS, type Band } from '../rules/cwn/bands.ts';
import type { FieldChip, FieldSide, FieldUnit } from './cwn-field.ts';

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
