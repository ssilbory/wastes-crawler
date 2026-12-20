import { describe, expect, it } from 'vitest';
import {
  byNight,
  canSurprise,
  driveAt,
  driveWaves,
  FULL_ALERT,
  fuelPerHex,
  rideHp,
  roused,
  salePrice,
  sneakModifier,
  waves,
} from '../../../src/rules/cwn/raids.ts';

describe('a raid’s night and alert', () => {
  it('goes in by night from the night step on', () => {
    expect([byNight(5, 6), byNight(6, 6), byNight(7, 6)]).toEqual([false, true, true]);
  });

  it('rouses a step at a time, never past full alert', () => {
    expect([0, 1, 2, 3].map(roused)).toEqual([1, 2, 3, FULL_ALERT]);
  });

  it('takes 1 off Sneak only while the camp stirs (2.3.1)', () => {
    expect([0, 1, 2, 3].map(sneakModifier)).toEqual([0, -1, 0, 0]);
  });

  it('gives a free round only before the camp is awake (2.4.2.2)', () => {
    expect([0, 1, 2, 3].map(canSurprise)).toEqual([true, true, false, false]);
  });
});

describe('the waves at full alert', () => {
  it('come in fours every other round until the pool is spent', () => {
    expect(waves(10, 4, 2)).toEqual([
      { round: 1, count: 4 },
      { round: 3, count: 4 },
      { round: 5, count: 2 },
    ]);
    expect(waves(4, 4, 2)).toEqual([{ round: 1, count: 4 }]);
    expect(waves(0, 4, 2)).toEqual([]);
  });
});

describe('a vehicle raid’s foes', () => {
  const drive = { aboard: 4, waveSize: 4, waveEvery: 2 };

  it('puts up to `aboard` in the vehicle, then the rest on foot in waves', () => {
    expect(driveWaves(19, 5, drive)).toEqual({
      aboard: 4,
      foot: [
        { round: 3, count: 4 },
        { round: 5, count: 4 },
        { round: 7, count: 4 },
        { round: 9, count: 3 },
      ],
    });
  });

  it('seats no more than the vehicle holds, the first wave’s rest on foot', () => {
    expect(driveWaves(10, 1, drive)).toEqual({
      aboard: 1,
      foot: [
        { round: 1, count: 3 },
        { round: 3, count: 4 },
        { round: 5, count: 2 },
      ],
    });
  });

  it('fills the vehicle before any wave when it carries more than a wave', () => {
    expect(driveWaves(9, 16, { aboard: 6, waveSize: 3, waveEvery: 1 })).toEqual({
      aboard: 6,
      foot: [{ round: 2, count: 3 }],
    });
  });

  it('takes a depth’s own numbers, or the last for deeper depths', () => {
    const deep = { aboard: 1, waveSize: 1, waveEvery: 2 };
    const by = { plain: [drive, deep], magic: [deep], byVehicle: {} };
    expect([0, 1, 5].map((d) => driveAt(by, 'plain', d, 'car'))).toEqual([drive, deep, deep]);
    expect(driveAt(by, 'magic', 0, 'car')).toEqual(deep);
  });

  it('takes a vehicle’s own numbers over the depth’s, in each world', () => {
    const apc = { aboard: 6, waveSize: 6, waveEvery: 3 };
    const by = {
      plain: [drive],
      magic: [drive],
      byVehicle: { apc: { plain: apc, magic: { ...apc, aboard: 2 } } },
    };
    expect(driveAt(by, 'plain', 2, 'apc')).toEqual(apc);
    expect(driveAt(by, 'magic', 0, 'apc')).toEqual({ ...apc, aboard: 2 });
    expect(driveAt(by, 'plain', 2, 'truck')).toEqual(drive);
  });

  it('has only those left, and none when the camp is empty', () => {
    expect(driveWaves(2, 5, drive)).toEqual({ aboard: 2, foot: [] });
    expect(driveWaves(0, 5, drive)).toEqual({ aboard: 0, foot: [] });
  });
});

describe('a stolen vehicle', () => {
  it('keeps tenths of its hit points, rounded up, and at least one (3.9.1)', () => {
    expect([rideHp(30, 1), rideHp(35, 1), rideHp(10, 4), rideHp(1, 1), rideHp(0, 1)]).toEqual([
      3, 4, 4, 1, 1,
    ]);
  });

  it('burns a road hex’s share of its tank, twice that with a fault', () => {
    expect(fuelPerHex(8, 1, 8, false)).toBe(1);
    expect(fuelPerHex(5, 1, 8, true)).toBe(1.25);
  });

  it('sells for a percent of list times its share of hit points', () => {
    expect(salePrice(5000, 25, 30, 30)).toBe(1250);
    expect(salePrice(5000, 25, 9, 30)).toBe(375);
    expect(salePrice(1000, 25, 3, 10)).toBe(75);
    expect(salePrice(1000, 25, 12, 10)).toBe(250);
  });
});
