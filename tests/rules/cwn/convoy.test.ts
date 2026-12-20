import { describe, expect, it } from 'vitest';
import {
  drawFuel,
  fuelShort,
  mendBill,
  overTow,
  repairBill,
  slowest,
  towRoom,
} from '../../../src/rules/cwn/convoy.ts';

describe('towing', () => {
  it('tows one behind the rig and one behind each driven vehicle', () => {
    expect(towRoom(0)).toBe(1);
    expect(towRoom(2)).toBe(3);
    expect(overTow(1, 0)).toBe(0);
    expect(overTow(2, 0)).toBe(1);
    expect(overTow(2, 1)).toBe(0);
    expect(overTow(0, 0)).toBe(0);
  });
});

describe('a hex’s fuel for a convoy', () => {
  it('burns each tank first, then the jerrycans for what the tanks lack', () => {
    expect(drawFuel([5, 1], [2, 3], 4)).toEqual({ tanks: [3, 0], cans: 2 });
    expect(drawFuel([5], [2], 0)).toEqual({ tanks: [3], cans: 0 });
    expect(drawFuel([], [], 3)).toEqual({ tanks: [], cans: 3 });
  });

  it('is short when the jerrycans can’t make up the tanks, and says by how much', () => {
    expect(drawFuel([0, 0], [2, 3], 4)).toBeNull();
    expect(fuelShort([0, 0], [2, 3], 4)).toBe(1);
    expect(fuelShort([5, 1], [2, 3], 4)).toBe(0);
    expect(fuelShort([1], [2], 1)).toBe(0);
    // A tank missing from the list counts as empty.
    expect(drawFuel([], [1], 1)).toEqual({ tanks: [0], cans: 0 });
    expect(fuelShort([], [1], 0)).toBe(1);
  });
});

describe('a garage’s bills', () => {
  it('charges a price a hit point lacking, and a percent of list for the fault', () => {
    expect(repairBill(21, 50)).toBe(1050);
    expect(repairBill(0, 50)).toBe(0);
    expect(repairBill(-3, 50)).toBe(0);
    expect(mendBill(5000, 5)).toBe(250);
    expect(mendBill(1001, 5)).toBe(51);
  });
});

describe('the convoy’s chase', () => {
  it('runs at its slowest vehicle, the first of them on a tie', () => {
    expect(slowest([0, 1, -1])).toBe(2);
    expect(slowest([0, 0])).toBe(0);
  });
});
