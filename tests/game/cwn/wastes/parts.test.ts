import { describe, expect, it } from 'vitest';
import type { Part, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { beginFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { sellVehicle } from '../../../../src/game/cwn/wastes/fleet-garage.ts';
import { leaveRig, rejoinRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { payOut } from '../../../../src/game/cwn/wastes/money.ts';
import {
  partCost,
  partName,
  partPrice,
  partSaleProblem,
  sellPart,
} from '../../../../src/game/cwn/wastes/parts.ts';
import { fitPart, takeOffPart } from '../../../../src/game/cwn/wastes/refit.ts';
import { readWastesSlot } from '../../../../src/game/cwn/wastes/save.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { kept, operator } from './helpers.ts';
import { atGarage, design, fitting, gun } from './refit-helpers.ts';
import { away, calm as ctx, fightTo, thugs } from './split-helpers.ts';

const rng = () => createRng('parts');
const { scrap, bullet } = ctx.content.currency;
/** What the crew holds and has with it, in dollars at the prices a garage pays out. */
const worth = (w: WastesWorld) => w.stash.scrap * scrap + w.stash.bullets * bullet;
const reload = (w: WastesWorld): WastesWorld => {
  const slot = readWastesSlot(JSON.stringify(w));
  if (slot.kind !== 'world') throw new Error(slot.kind);
  return slot.world;
};

describe('selling a part (Refits, Parts)', () => {
  it('pays a quarter of list at once, in scrap and the rest in bullets', () => {
    const w = atGarage();
    w.stash.parts = [gun('shotgun'), fitting('ram-plate'), gun('shotgun')];
    const before = worth(w);
    expect(partPrice(ctx, gun('shotgun'))).toBe(50);
    expect(sellPart(ctx, w, gun('shotgun'))).toBeNull();
    expect(w.stash.parts).toEqual([fitting('ram-plate'), gun('shotgun')]);
    expect(worth(w) - before).toBe(50);
    expect([w.day, w.log.at(-1)]).toEqual([1, 'The garage buys the Shotgun for $50.']);
    const bullets = w.stash.bullets;
    payOut(ctx, w, scrap + bullet * 2);
    expect(w.stash.bullets).toBe(bullets + 2);
  });

  it('takes a garage, the part, and a part worth something', () => {
    const w = atGarage();
    expect(sellPart(ctx, w, gun('rifle'))).toBe('there’s no such part');
    const relic: Part = { kind: 'fitting', id: 'relic' };
    w.stash.parts = [fitting('cargo-space'), relic, gun('rifle')];
    expect(partSaleProblem(ctx, w, fitting('cargo-space'))).toBe('it’s worth nothing to a garage');
    expect([partName(ctx, relic), partCost(ctx, relic)]).toEqual(['relic', 0]);
    w.position = { col: 2, row: 1 };
    expect(partSaleProblem(ctx, w, gun('rifle'))).toBe('that takes a garage');
    w.encounter = thugs();
    expect(partSaleProblem(ctx, w, gun('rifle'))).toBe('deal with the encounter first');
  });

  it('never makes money of what a garage sold', () => {
    const { fittings, guns } = ctx.rules.vehicles.refit;
    for (const part of [...fittings.map(fitting), ...guns.map(gun)])
      for (const ref of ['rig', 'vehicle-1']) {
        const w = atGarage();
        design(w, 'truck');
        const sale = structuredClone(w);
        sellVehicle(ctx, sale, 'vehicle-1');
        if (fitPart(ctx, w, part, 'shelf', 'scrap', rng(), ref)) continue;
        const spent = worth(w);
        expect(takeOffPart(ctx, w, part, rng(), ref)).toBeNull();
        expect(fitPart(ctx, w, part, 'parts', 'scrap', rng(), ref)).toBeNull();
        expect(takeOffPart(ctx, w, part, rng(), ref)).toBeNull();
        expect(worth(w)).toBe(spent);
        expect(sellPart(ctx, w, part)).toBeNull();
        expect(worth(w)).toBeLessThan(worth(atGarage()));
        // The vehicle itself is worth no more for it.
        sellVehicle(ctx, w, 'vehicle-1');
        expect(worth(w)).toBeLessThan(worth(sale));
      }
  });
});

describe('a split crew’s parts', () => {
  const split = () => {
    const w = atGarage([operator('a'), operator('b')]);
    w.stash.parts = [gun('shotgun')];
    expect(leaveRig(ctx, w, { stay: ['b'], vehicle: 'vehicle-1' })).toBeNull();
    return w;
  };

  it('stay with the group that has them, as its money does', () => {
    const w = split();
    expect(sellPart(ctx, w, gun('shotgun'))).toBe('there’s no such part');
    expect(fitPart(ctx, w, gun('shotgun'), 'parts', 'scrap', rng(), 'vehicle-1')).toBe(
      'there’s no such part',
    );
    expect(fitPart(ctx, w, fitting('tool-rack'), 'shelf', 'scrap', rng(), 'vehicle-1')).toMatch(
      /the party carries 0$/,
    );
    expect(fitPart(ctx, w, gun('shotgun'), 'shelf', 'scrap', rng())).toMatch(/rig/);
    away(w).finds.scrap = 300;
    expect(fitPart(ctx, w, fitting('tool-rack'), 'shelf', 'scrap', rng(), 'vehicle-1')).toBeNull();
    expect(takeOffPart(ctx, w, fitting('tool-rack'), rng(), 'vehicle-1')).toBeNull();
    expect(away(w).finds).toMatchObject({ scrap: 50, parts: [fitting('tool-rack')] });
    expect(w.stash.parts).toEqual([gun('shotgun')]);
    expect(reload(w)).toEqual(w);
    expect(rejoinRig(ctx, w, rng())).toBeNull();
    expect(w.stash.parts).toEqual([gun('shotgun'), fitting('tool-rack')]);
  });

  it('are lost with the party, and counted', () => {
    const w = split();
    away(w).finds.parts = [gun('rifle'), gun('rifle')];
    w.encounter = thugs();
    fightTo(ctx, w, 'enemy', { a: 'dead' });
    expect(w.handover).toMatchObject({ parts: 2 });
    expect(w.stash.parts).toEqual([gun('shotgun')]);
  });
});

describe('a save and its vehicles’ parts', () => {
  it('comes back as it was, and one from before parts has none', () => {
    const w = atGarage();
    takeOffPart(ctx, w, fitting('ram-plate'), rng());
    expect(reload(w)).toEqual(w);
    const old: unknown = JSON.parse(JSON.stringify(atGarage()));
    delete (old as { stash: { parts?: unknown } }).stash.parts;
    const back = reload(old as WastesWorld);
    expect(back.stash.parts).toEqual([]);
    expect(back.rig.design).toBeNull();
  });

  it('keeps extra Armor Plating from before the limit, until it comes off', () => {
    const w = atGarage();
    const plate = fitting('armor-plating');
    design(w, 'truck', [plate.id, plate.id, plate.id], ['rifle']);
    const back = reload(w);
    expect(back.rig.design?.fittings).toHaveLength(3);
    back.encounter = thugs();
    const b = beginFight(ctx, back, rng(), true);
    expect(b.combatants.find((c) => c.id === 'rig')?.armor).toBe(15);
    back.encounter = null;
    // Another part still goes on beside the three.
    expect(fitPart(ctx, back, fitting('ram-plate'), 'shelf', 'scrap', rng())).toBeNull();
    expect(takeOffPart(ctx, back, plate, rng())).toBeNull();
    for (const from of ['parts', 'shelf'] as const)
      expect(fitPart(ctx, back, plate, from, 'scrap', rng())).toBe(
        "Armor Plating can't go on this Truck again",
      );
    expect(sellPart(ctx, back, plate)).toBeNull();
  });

  it('keeps two on a kept car, and puts one back only once both are off', () => {
    const w = atGarage();
    const plate = fitting('armor-plating');
    w.fleet = [
      { ...kept({ model: 'car', hp: 30, fuel: 5, fault: false }), fittings: [plate.id, plate.id] },
    ];
    const back = reload(w);
    const putBack = () => fitPart(ctx, back, plate, 'parts', 'scrap', rng(), 'vehicle-1');
    expect(back.fleet[0]?.fittings).toHaveLength(2);
    expect(takeOffPart(ctx, back, plate, rng(), 'vehicle-1')).toBeNull();
    expect(putBack()).toBe("Armor Plating can't go on this Car again");
    expect(takeOffPart(ctx, back, plate, rng(), 'vehicle-1')).toBeNull();
    expect(putBack()).toBeNull();
    expect(back.fleet[0]?.fittings).toEqual([plate.id]);
  });

  it('keeps guns and overloads from before the rules, on the rig and off it', () => {
    const w = atGarage();
    const full = Array.from({ length: 4 }, () => 'armor-plating');
    design(w, 'car', full, ['grnd-launcher', 'demo-charge']);
    const back = reload(w);
    expect(back.rig.design).toEqual(w.rig.design);
    for (const id of ['grnd-launcher', 'demo-charge'])
      expect(takeOffPart(ctx, back, gun(id), rng())).toBeNull();
    expect(takeOffPart(ctx, back, fitting('armor-plating'), rng())).toBeNull();
    expect(nth(back.stash.parts, 2)).toEqual(fitting('armor-plating'));
  });
});
