import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { loadoutOf } from '../../../../src/game/cwn/wastes/chassis.ts';
import { leaveRig } from '../../../../src/game/cwn/wastes/leave.ts';
import {
  fitPart,
  lastGun,
  refitOffers,
  refitProblem,
  takeOffPart,
  takeOffProblem,
  type PartSource,
} from '../../../../src/game/cwn/wastes/refit.ts';
import { strainSlack } from '../../../../src/game/cwn/wastes/strain.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { operator } from './helpers.ts';
import { atGarage, carried, design, fitting, gun } from './refit-helpers.ts';
import { away, calm as ctx } from './split-helpers.ts';

const rng = () => createRng('refit');
const stock = structuredClone(ctx.rules.vehicles.rig);
const offer = (w: WastesWorld, id: string, from: PartSource, ref = 'rig') =>
  refitOffers(ctx, w, ref).find(
    (o) => o.part.id === id && JSON.stringify(o.from) === JSON.stringify(from),
  );

describe('fitting a part at a garage (CWN 3.9.2, 3.9.3)', () => {
  it('costs its list price and a day, with no rent', () => {
    const w = atGarage();
    expect(offer(w, 'armor-plating', 'shelf', 'vehicle-1')).toEqual({
      part: fitting('armor-plating'),
      from: 'shelf',
      dollars: 5000,
      problem: null,
    });
    const why = fitPart(ctx, w, fitting('armor-plating'), 'shelf', 'scrap', rng(), 'vehicle-1');
    expect(why).toBeNull();
    expect([w.day, w.stash.scrap]).toEqual([2, 99_500]);
    expect(w.fleet[0]?.fittings).toEqual(['armor-plating']);
    expect(w.log).toContain('The garage starts work: the Armor Plating goes on the car for $5000.');
    expect(w.log.at(-1)).toBe('Day 2. The Armor Plating is on the car.');
  });

  it('adds a far map’s markup to the shelf’s price', () => {
    const { maps } = ctx.content;
    const marked = { ...ctx.content, maps: [{ ...nth(maps, 0), markup: 50 }, nth(maps, 1)] };
    const shelf = refitOffers({ ...ctx, content: marked }, atGarage(), 'vehicle-1');
    expect(shelf.find((o) => o.part.id === 'tool-rack')?.dollars).toBe(3750);
  });

  it('sells only what does something, and unrestricted guns', () => {
    const shelf = refitOffers(ctx, atGarage(), 'rig').filter((o) => o.from === 'shelf');
    const ids = shelf.map((o) => o.part.id);
    expect(ids).toContain('living-quarters');
    expect(ids.filter((id) => ['medbay', 'cargo-space', 'automatic-rifle'].includes(id))).toEqual(
      [],
    );
    expect(ids.slice(-4)).toEqual(['rifle', 'shotgun', 'semi-auto-shotgun', 'sniper-rifle']);
  });

  it('gives a stock rig a design of its own, never changing the content’s', () => {
    const w = atGarage();
    expect(takeOffPart(ctx, w, fitting('ram-plate'), rng())).toBeNull();
    expect(w.rig.design?.fittings).not.toContain('ram-plate');
    expect(w.rig).toMatchObject({ mods: stock.mods, factory: stock.mods });
    expect(fitPart(ctx, w, fitting('ram-plate'), 'parts', 'scrap', rng())).toBeNull();
    expect(w.stash.parts).toEqual([]);
    expect(w.stash.scrap).toBe(100_000);
    expect(ctx.rules.vehicles.rig).toEqual(stock);
  });

  it('is refused for want of room, money, or a part', () => {
    const w = atGarage();
    const fit = (id: string, from: PartSource = 'shelf', pay: 'scrap' | 'credits' = 'scrap') =>
      fitPart(ctx, w, fitting(id), from, pay, rng());
    expect(fit('armor-plating')).toBe("17 Mass is more than the Truck's 14");
    expect(fit('medbay')).toBe('there’s no such part');
    expect(fit('ram-plate', 'parts')).toBe('there’s no such part');
    expect(fit('ram-plate', { operator: 'a' })).toBe('there’s no such part');
    expect(takeOffPart(ctx, w, fitting('offroad-package'), rng())).toBeNull();
    w.stash.scrap = 5;
    expect(fit('armor-plating')).toMatch(/^that's 500 scrap/);
    const far = {
      ...ctx,
      content: {
        ...ctx.content,
        maps: ctx.content.maps.map((m) => ({
          ...m,
          sites: m.sites.map((s) => ({ ...s, services: { ...s.services, credits: false } })),
        })),
      },
    };
    expect(fitPart(far, w, fitting('armor-plating'), 'shelf', 'credits', rng())).toBe(
      'credits are no good out here',
    );
    expect(w.day).toBe(2);
    expect(refitOffers(ctx, w, 'vehicle-9')).toEqual([]);
  });

  it('takes a garage, the vehicle, and no other business', () => {
    const w = atGarage();
    w.position = { col: 2, row: 1 };
    expect(refitProblem(ctx, w, 'rig')).toBe('that takes a garage');
    expect(takeOffProblem(ctx, w, fitting('ram-plate'))).toBe('that takes a garage');
    expect(offer(w, 'tool-rack', 'shelf')?.problem).toBe('that takes a garage');
    w.position = { col: 1, row: 1 };
    expect(fitPart(ctx, w, fitting('tool-rack'), 'shelf', 'scrap', rng(), 'vehicle-9')).toBe(
      'there’s no such vehicle',
    );
    w.over = true;
    expect(refitProblem(ctx, w, 'rig')).toBe('the game is over');
  });

  it('is lost with the party that waits for it', () => {
    const w = atGarage([operator('a'), operator('b')]);
    leaveRig(ctx, w, { stay: ['b'], vehicle: 'vehicle-1' });
    away(w).finds.scrap = 1000;
    // Its driver turns while the garage works.
    w.infected = ['a'];
    w.strain = { a: 50 };
    fitPart(ctx, w, fitting('tool-rack'), 'shelf', 'scrap', rng(), 'vehicle-1');
    expect([w.fleet, w.away]).toEqual([[], null]);
    expect(w.log.at(-1)).toMatch(/The work is lost with the car\.$/);
  });

  it('says nothing more once the game is lost', () => {
    const w = atGarage([operator('a')]);
    w.infected = ['a'];
    w.strain = { a: 50 };
    expect(takeOffPart(ctx, w, fitting('ram-plate'), rng())).toBeNull();
    expect(w.over).toBeTruthy();
    expect(w.log.at(-1)).not.toMatch(/with the crew’s parts/);
  });
});

describe('a gun off someone’s back', () => {
  it('is mounted for the day alone, one of a stack at a time, heavy ones too', () => {
    const w = atGarage([
      operator('a', { inventory: [carried('rifle', { quantity: 2 })] }),
      operator('b', { inventory: [carried('hvy-machine-gun')] }),
    ]);
    const { inventory } = nth(w.crew, 0);
    expect(
      fitPart(ctx, w, gun('rifle'), { operator: 'a' }, 'scrap', rng(), 'vehicle-1'),
    ).toBeNull();
    expect(w.crew[0]?.inventory).toEqual([carried('rifle')]);
    expect(inventory[0]?.quantity).toBe(2);
    expect(w.stash.scrap).toBe(100_000);
    expect(w.log).toContain('The garage starts work: the Rifle goes on the car, a’s own.');
    expect(offer(w, 'hvy-machine-gun', { operator: 'b' }, 'vehicle-1')?.problem).toBe(
      'the Car has 1 hardpoint',
    );
    expect(takeOffPart(ctx, w, gun('rifle'), rng(), 'vehicle-1')).toBeNull();
    expect(offer(w, 'hvy-machine-gun', { operator: 'b' }, 'vehicle-1')?.problem).toBeNull();
    expect(w.stash.parts).toEqual([gun('rifle')]);
  });

  it('must be one a vehicle can carry, unmodded, and here', () => {
    const w = atGarage([
      operator('a', {
        inventory: [
          carried('light-pistol'),
          carried('demo-charge'),
          carried('grnd-launcher'),
          carried('rifle', { serial: 'x', mods: [] }),
          { kind: 'armor', id: 'street-leathers', quantity: 1 },
        ],
      }),
      operator('b', { inventory: [carried('shotgun')] }),
    ]);
    const own = () => refitOffers(ctx, w, 'vehicle-1').filter((o) => typeof o.from !== 'string');
    expect(own().map((o) => o.part.id)).toEqual(['shotgun']);
    expect(leaveRig(ctx, w, { stay: ['b'], vehicle: 'vehicle-1' })).toBeNull();
    expect(own()).toEqual([]);
  });

  it('knows when it’s their only one', () => {
    const packs = [
      [carried('rifle'), carried('knife')],
      [carried('rifle', { quantity: 2 })],
      [carried('rifle'), carried('light-pistol')],
      [carried('rifle'), carried('rifle', { serial: 'x', mods: [] })],
    ];
    expect(packs.map((inventory) => lastGun(ctx, operator('a', { inventory }), 'rifle'))).toEqual([
      true,
      false,
      false,
      false,
    ]);
  });
});

describe('taking a part off', () => {
  it('goes to the parts, over a day, with hit points past the new most lost', () => {
    const w = atGarage();
    Object.assign(nth(w.fleet, 0), { fittings: ['extra-durability'], hp: 38 });
    const off = (id: string) => takeOffPart(ctx, w, fitting(id), rng(), 'vehicle-1');
    expect(off('tool-rack')).toBe('the car has no such part');
    expect(off('extra-durability')).toBeNull();
    expect(w.fleet[0]).toMatchObject({ fittings: [], hp: 30 });
    expect(w.stash.parts).toEqual([fitting('extra-durability')]);
    expect(w.log.at(-1)).toBe('Day 2. The Extra Durability is with the crew’s parts.');
    fitPart(ctx, w, fitting('extra-durability'), 'parts', 'scrap', rng(), 'vehicle-1');
    expect(w.fleet[0]?.hp).toBe(30);
  });

  it('names what has to come off before it', () => {
    const w = atGarage();
    design(w, 'truck', ['hardpoint-support'], ['rifle', 'shotgun']);
    expect(takeOffProblem(ctx, w, fitting('hardpoint-support'))).toMatch(/^the Truck has 1 hardpo/);
  });

  it('works on what garages don’t sell, but barred guns stay off for good', () => {
    const w = atGarage();
    design(w, 'truck', ['medbay'], ['grnd-launcher']);
    expect(takeOffPart(ctx, w, gun('grnd-launcher'), rng())).toBeNull();
    expect(takeOffPart(ctx, w, fitting('medbay'), rng())).toBeNull();
    expect(offer(w, 'grnd-launcher', 'parts')?.problem).toBe('it can’t be mounted on a vehicle');
    expect(offer(w, 'medbay', 'parts')?.problem).toBeNull();
    expect(loadoutOf(ctx, w)).toEqual({ model: 'truck', fittings: [], weapons: [] });
  });

  it('leaves the quarters on while someone Infected would turn without them', () => {
    const w = atGarage();
    const quarters = fitting('living-quarters');
    w.infected = ['a'];
    expect(takeOffProblem(ctx, w, quarters)).toBeNull();
    w.strain = { a: strainSlack(ctx, w, nth(w.crew, 0)) };
    expect(takeOffProblem(ctx, w, quarters)).toMatch(/^a would turn without them/);
    w.infected = [];
    expect(takeOffProblem(ctx, w, quarters)).toBeNull();
  });
});
