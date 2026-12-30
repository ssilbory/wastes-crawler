import { describe, expect, it } from 'vitest';
import { WastesContentSchema, type WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { driveIn, driveInCost } from '../../../../src/game/cwn/wastes/drive-in.ts';
import { travelTo } from '../../../../src/game/cwn/wastes/journey.ts';
import { leaveRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { nearestPump } from '../../../../src/game/cwn/wastes/low-fuel.ts';
import { route, viewOf } from '../../../../src/game/cwn/wastes/map.ts';
import { paceOf } from '../../../../src/game/cwn/wastes/pace.ts';
import { takeOffPart } from '../../../../src/game/cwn/wastes/refit.ts';
import { roadMapOffer } from '../../../../src/game/cwn/wastes/road-maps.ts';
import { readWastesSlot } from '../../../../src/game/cwn/wastes/save.ts';
import {
  camp,
  DAY_SPENT,
  fuelExit,
  fuelShortfall,
  NO_FUEL,
  scavengeFuel,
  step,
} from '../../../../src/game/cwn/wastes/travel.ts';
import { fittedTank } from '../../../../src/game/cwn/wastes/world.ts';
import { parkedRig } from '../../../../src/render/wastes-split.ts';
import { wastesHexInfo } from '../../../../src/render/wastes-info.ts';
import { nth } from '../combat/helpers.ts';
import { JACKALS } from '../crawl/raid-helpers.ts';
import { beside, jackals } from './drive-in-helpers.ts';
import { ctx, kept, tinyCtx } from './helpers.ts';
import { atGarage, design, fitting } from './refit-helpers.ts';
import { calm, crewOut, dice, splitCrew, thugs } from './split-helpers.ts';

// The Offroad Package (CWN 3.9.2) keeps the rig's pace off the highway (Sam's call, Speed).
const OPEN = { col: 2, row: 2 };
const ROAD = { col: 3, row: 1 };
const car = { model: 'car', hp: 30, fuel: 5, fault: false };

/** A crew on open ground in a truck with no package. */
function slow(): WastesWorld {
  const w = crewOut();
  design(w, 'truck', ['living-quarters', 'tool-rack']);
  w.rig.fuel = 10;
  return w;
}

describe('a rig with no Offroad Package', () => {
  it('takes half a day and half a tank for a hex off the highway, and two a day', () => {
    const w = slow();
    expect(step(calm, w, OPEN, dice())).toBeNull();
    expect([w.steps, w.rig.fuel]).toEqual([4, 5]);
    expect(step(calm, w, { col: 3, row: 2 }, dice())).toBeNull();
    expect([w.steps, w.rig.fuel, w.rig.spare]).toEqual([8, 0, 10]);
    expect(step(calm, w, OPEN, dice())).toBe(DAY_SPENT);
    camp(calm, w, dice());
    expect(step(calm, w, OPEN, dice())).toBeNull();
    // The highway is as quick as ever.
    const { steps } = w;
    expect(step(calm, w, { col: 2, row: 1 }, dice())).toBeNull();
    expect(w.steps).toBe(steps + 1);
  });

  it('is a rig whose package came off, one saved without it, or any car', () => {
    const w = atGarage();
    expect(paceOf(calm, w)).toEqual(calm.content.travel);
    expect(takeOffPart(calm, w, fitting('offroad-package'), dice())).toBeNull();
    expect(paceOf(calm, w).offroadSteps).toBe(4);
    const slot = readWastesSlot(JSON.stringify(w));
    if (slot.kind !== 'world') throw new Error(slot.kind);
    expect(slot.world).toEqual(w);
    expect(paceOf(calm, slot.world)).toMatchObject({ roadSteps: 1, offroadSteps: 4 });
    design(w, 'car');
    expect(paceOf(calm, w).offroadSteps).toBe(4);
  });

  it('holds its kept vehicles to its pace, and burns their fuel for it', () => {
    const w = slow();
    w.fleet = [{ ...kept(car), driver: 'b', fittings: ['offroad-package'] }];
    expect(step(calm, w, OPEN, dice())).toBeNull();
    expect([w.steps, w.rig.fuel, nth(w.fleet, 0).fuel]).toEqual([4, 5, 2.5]);
  });

  it('leaves a party on foot or in a kept vehicle at its own pace', () => {
    const afoot = splitCrew(['a'], {}, slow());
    expect(paceOf(calm, afoot)).toMatchObject({ roadSteps: 4, offroadSteps: 4 });
    const w = slow();
    w.fleet = [{ ...kept(car), driver: 'b' }];
    expect(leaveRig(calm, w, { stay: ['a'], vehicle: 'vehicle-1' })).toBeNull();
    expect(paceOf(calm, w)).toEqual(calm.content.travel);
    expect(step(calm, w, OPEN, dice())).toBeNull();
    expect([w.steps, nth(w.fleet, 0).fuel]).toEqual([2, 3.75]);
    expect(parkedRig(calm, w)?.walk?.hexes).toBe(1);
    // Foes at the parked rig change nothing about how the party travels.
    w.encounter = thugs('rig');
    expect(paceOf(calm, w)).toEqual(calm.content.travel);
  });
});

describe('planning at the slower pace', () => {
  it('goes round by the highway where that is quicker now', () => {
    const w = atGarage(undefined, ctx);
    const view = viewOf(ctx.content, 'city-edge');
    const offroad = () => {
      const path = route(view, { col: 14, row: 12 }, { col: 2, row: 0 }, paceOf(ctx, w)) ?? [];
      return path.filter((h) => view.danger(h) !== 'road').length;
    };
    expect(offroad()).toBe(17);
    design(w, 'truck');
    expect(offroad()).toBe(12);
  });

  it('tells the days and fuel of a drive, and the nearest pump’s', () => {
    const w = slow();
    const says = () => wastesHexInfo(calm, w, OPEN).lines[0];
    expect(says()).toBe('1 hex away: 4 eighths of driving (0.5 days), about 5.0 fuel.');
    w.position = { col: 5, row: 2 };
    w.explored.tiny = ['1,1'];
    const pump = () => nearestPump(calm, w)?.need;
    expect(pump()).toBe(6.25);
    w.position = { col: 3, row: 2 };
    w.rig.design = null;
    expect(says()).toBe('1 hex away: 2 eighths of driving (0.3 days), about 2.5 fuel.');
  });

  it('weighs a road map’s way by it', () => {
    const maps = ctx.content.maps.map((m) => ({
      ...m,
      overlay: m.overlay.map((row) => row.replaceAll('=', '.')),
    }));
    const roadless = { ...ctx, content: { ...ctx.content, maps } };
    const w = atGarage(undefined, roadless);
    const quick = roadMapOffer(roadless, w)?.steps as number;
    design(w, 'truck');
    expect(roadMapOffer(roadless, w)?.steps).toBe(quick * 2);
  });

  it('counts it in the drive into a camp', () => {
    const w = beside();
    const quick = driveInCost(ctx, w, jackals);
    design(w, 'truck');
    const cost = driveInCost(ctx, w, jackals);
    expect(cost).toEqual({ steps: quick.steps * 2, fuel: quick.fuel * 2 });
    expect(driveIn(ctx, w, JACKALS)).toBeNull();
    expect(w.steps).toBe(cost.steps);
  });

  it('camps on the way when the day runs out', () => {
    const w = slow();
    w.rig.spare = 30;
    w.steps = 5;
    expect(travelTo(calm, w, OPEN, dice())).toBeNull();
    expect([w.day, w.steps, w.position]).toEqual([2, 4, OPEN]);
  });
});

describe('no one stranded by it', () => {
  it('enters any hex within a day, on a tank or less, in every chassis', () => {
    const { stepsPerDay, ...steps } = ctx.content.travel;
    expect(Math.max(...Object.values(steps))).toBeLessThanOrEqual(stepsPerDay);
    const bad = { ...ctx.content, travel: { ...ctx.content.travel, unfittedOffroadSteps: 9 } };
    expect(WastesContentSchema.safeParse(ctx.content).success).toBe(true);
    expect(WastesContentSchema.safeParse(bad).error?.issues[0]?.message).toBe(
      'every hex must be crossable in a day',
    );
    for (const model of ctx.rules.vehicles.rigBudget.models) {
      const w = slow();
      design(w, model);
      w.rig.mods = [];
      w.rig.factory = [];
      Object.assign(w.rig, { fuel: fittedTank(calm, w), spare: 0 });
      expect(step(calm, w, OPEN, dice())).toBeNull();
      expect(w.rig.fuel).toBeGreaterThanOrEqual(0);
    }
  });

  it('scavenges enough for a slower hex, with thirsty vehicles in tow', () => {
    const w = slow();
    Object.assign(w.rig, { fuel: 0, spare: 0 });
    expect(step(calm, w, OPEN, dice())).toBe(NO_FUEL);
    expect(fuelExit(calm, w, OPEN)?.reachable).toBeUndefined();
    expect(fuelShortfall(calm, w)).toBe(1.25);
    const truck = { model: 'truck', hp: 35, fuel: 0, fault: true };
    w.fleet = ['a', 'b', 'c'].map((driver, i) => ({ ...kept(truck, `v-${i}`), driver }));
    w.crew = [...w.crew, { ...nth(w.crew, 0), id: 'd' }];
    let days = 0;
    while (step(calm, w, OPEN, dice()) !== null && days < 10) {
      expect(scavengeFuel(calm, w, dice())).toBeNull();
      days++;
    }
    expect(w.position).toEqual(OPEN);
    expect(days).toBeLessThan(5);
  });

  it('still says a highway hex in reach while open ground is not', () => {
    const w = slow();
    Object.assign(w.rig, { fuel: 2, spare: 0 });
    expect(fuelExit(calm, w, OPEN)).toEqual({ reachable: ROAD, routeBlocked: true });
    expect(fuelShortfall(calm, w)).toBe(3);
    expect(paceOf(tinyCtx, w).offroadSteps).toBe(4);
  });
});
