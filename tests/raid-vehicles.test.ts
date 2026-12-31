import { describe, expect, it } from 'vitest';
import { crewSide } from '../src/game/cwn/wastes/party-side.ts';
import { readyVehicles, RIGS, vehiclePlan } from '../tools/raid-vehicles.ts';
import { operator } from './game/cwn/wastes/helpers.ts';
import { atGarage } from './game/cwn/wastes/refit-helpers.ts';
import { calm as ctx } from './game/cwn/wastes/split-helpers.ts';

const none = { drop: '', fit: '', guns: null, cars: '' };
const crew = () =>
  ['a', 'b', 'c', 'd'].map((id, i) => operator(id, { skills: { drive: i, shoot: 1 } }));
const ready = (opts: Partial<Parameters<typeof vehiclePlan>[0]>) => {
  const w = atGarage(crew());
  readyVehicles(ctx, w, vehiclePlan({ ...none, ...opts }));
  return w;
};

describe('the vehicles pnpm vehicle-raids measures', () => {
  it('are the stock rig, or it refitted', () => {
    expect(ready({}).rig.design).toEqual({
      model: 'truck',
      fittings: ctx.rules.vehicles.rig.fittings,
      weapons: ['rifle'],
    });
    const w = ready({ drop: 'living-quarters', fit: 'armor-plating', guns: '' });
    expect(w.rig.design?.fittings).toContain('armor-plating');
    expect(w.rig.design).toMatchObject({ weapons: [] });
  });

  it('bring cars with the crew’s next best drivers, and riders', () => {
    const w = ready({ cars: 'motorcycle,car:2:rifle' });
    expect(w.fleet.map((v) => [v.model, v.driver, v.riders, v.weapons])).toEqual([
      ['motorcycle', 'c', [], []],
      ['car', 'b', ['a'], ['rifle']],
    ]);
    const side = crewSide(ctx, w, 'close', true);
    expect(side.filter((c) => c.kind === 'vehicle')).toHaveLength(3);
  });

  it('are the four rigs --compare sets side by side, each fitting the stock truck', () => {
    const [stock, plate, tough, both] = RIGS.map((r) => ready({ drop: r.drop, fit: r.fit }).rig);
    const has = (rig: typeof stock) =>
      ['armor-plating', 'extra-durability'].filter((id) => rig?.design?.fittings.includes(id));
    expect([stock, plate, tough, both].map(has)).toEqual([
      [],
      ['armor-plating'],
      ['extra-durability'],
      ['armor-plating', 'extra-durability'],
    ]);
    expect(tough?.hp).toBeGreaterThan(stock?.hp as number);
  });

  it('must fit, seat everyone, and have a driver each', () => {
    expect(() => ready({ fit: 'armor-plating' })).toThrow(/^the rig: 17 Mass/);
    expect(() => ready({ drop: 'medbay' })).toThrow('the rig has no medbay to drop');
    expect(() => ready({ cars: 'motorcycle:1:rifle' })).toThrow(/^motorcycle: /);
    expect(() => ready({ cars: 'motorcycle:3' })).toThrow(/^motorcycle: it seats/);
    expect(() => ready({ cars: 'car:5' })).toThrow('car: too few crew');
  });
});
