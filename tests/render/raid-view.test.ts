import { describe, expect, it } from 'vitest';
import { takeVehicle } from '../../src/game/cwn/crawl/raid-camp.ts';
import { newWastesWorld } from '../../src/game/cwn/wastes/world.ts';
import { driveLine, leadRows, rideRows } from '../../src/render/raid-view.ts';
import { createRng } from '../../src/rules/rng.ts';
import { scriptedThen } from '../helpers/scripted-rng.ts';
import { featuresOf, JACKALS, raiding } from '../game/cwn/crawl/raid-helpers.ts';
import { ctx, operator } from '../game/cwn/wastes/helpers.ts';

const town = (at = { col: 2, row: 12 }) => {
  const w = newWastesWorld(ctx, [operator('a')], createRng('rows'));
  w.position = at;
  w.stash.bullets = 500;
  return w;
};

describe('camp leads in town', () => {
  it('price each lead, and tell what a bought one showed', () => {
    const w = town();
    const [jackals] = leadRows(ctx, w);
    expect(jackals).toEqual({
      key: JACKALS,
      name: "The Chrome Jackals' camp",
      line: "The Chrome Jackals' camp · $100",
      detail: 'The lead tells where the camp is, what it has parked, and about how many hold it.',
      problem: null,
    });
    w.leads = [JACKALS];
    expect(leadRows(ctx, w)[0]).toMatchObject({
      line: "The Chrome Jackals' camp · known",
      detail: expect.stringMatching(
        /^At 16,4, with a motorcycle parked and about (9|10|11) holding it\.$/,
      ),
      problem: 'The crew already knows where it is.',
    });
    w.hideouts = { [JACKALS]: { taken: false, defendersLeft: 4, ran: true } };
    expect(leadRows(ctx, w)[0]?.detail).toMatch(
      /^At 16,4, with its vehicle driven off and about \d+ holding it\.$/,
    );
    w.hideouts = { [JACKALS]: { taken: true, defendersLeft: 0, ran: false } };
    expect(leadRows(ctx, w)[0]?.line).toBe("The Chrome Jackals' camp · taken");
  });
});

describe('the drive to the rig', () => {
  it('reads the hexes and the fuel in tenths, what it holds rounded down', () => {
    const w = raiding();
    expect(driveLine(ctx, w)).toBeNull();
    const crawl = w.crawl as NonNullable<typeof w.crawl>;
    crawl.at = (featuresOf(w, 'vehicle')[0] as { at: { x: number; y: number } }).at;
    takeVehicle(ctx, w, scriptedThen([6, 6, 1, 1], createRng('x')));
    (crawl.raid?.ride as { fuel: number }).fuel = 0.26;
    (w.away as { fuel: number }).fuel = 0;
    expect(driveLine(ctx, w)).toBe('1 hex to the rig: 0.5 fuel of 0.2');
    (w.away as { fuel: number }).fuel = 3;
    (w.away as { rigAt: { col: number; row: number } }).rigAt = { col: 16, row: 6 };
    expect(driveLine(ctx, w)).toBe('2 hexes to the rig: 1.0 fuel of 3.2');
  });
});

describe('stolen vehicles at the garage', () => {
  it('show their hit points, fault, and price, and why they can’t be sold here', () => {
    const w = town({ col: 14, row: 12 });
    w.stash.vehicles = [{ model: 'car', hp: 9, fuel: 0, fault: true }];
    expect(rideRows(ctx, w)).toEqual([
      {
        key: '0',
        index: 0,
        name: 'Car',
        line: 'Car · $375',
        detail: '9/30 HP, with a fault that burns double fuel.',
        problem: null,
      },
    ]);
    const far = town({ col: 20, row: 4 });
    far.stash.vehicles = [{ model: 'car', hp: 30, fuel: 0, fault: false }];
    expect(rideRows(ctx, far)[0]).toMatchObject({
      detail: '30/30 HP.',
      problem: 'A garage buys it.',
    });
  });
});
