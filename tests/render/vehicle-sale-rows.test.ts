import { describe, expect, it } from 'vitest';
import { leaveRig } from '../../src/game/cwn/wastes/leave.ts';
import { saleRows } from '../../src/render/vehicle-sale-rows.ts';
import { kept, operator } from '../game/cwn/wastes/helpers.ts';
import { atGarage, car } from '../game/cwn/wastes/refit-helpers.ts';
import { calm as ctx } from '../game/cwn/wastes/split-helpers.ts';

const lone = () => atGarage([operator('a')]);

describe('the vehicles a garage has for sale', () => {
  it('show their price and numbers, and that they come bare', () => {
    const rows = saleRows(ctx, atGarage(), 'scrap');
    expect(rows.map((r) => r.line)).toEqual([
      'For sale: Motorcycle · $1,000',
      'For sale: Car · $5,000',
      'For sale: Truck · $7,500',
    ]);
    expect(rows[1]).toMatchObject({
      key: 'sale-car',
      model: 'car',
      name: 'New Car',
      price: '$5,000',
      numbers: [
        { name: 'Speed', value: '0' },
        { name: 'Armor', value: '6' },
        { name: 'HP', value: '30' },
        { name: 'Seats', value: '5' },
        { name: 'Hardpoints', value: '1' },
        { name: 'Power', value: '3' },
        { name: 'Mass', value: '7' },
        { name: 'Tank', value: '5 fuel' },
      ],
      problem: null,
      warning: null,
    });
    expect(rows[1]?.text[0]).toBe(
      'New and bare: no fittings, guns, or mods. It comes with a full tank and no driver.',
    );
  });

  it('say why one can’t be bought', () => {
    const w = atGarage();
    w.stash.scrap = 100;
    const [bike, second] = saleRows(ctx, w, 'scrap');
    expect(bike?.problem).toBeNull();
    expect(second?.line).toBe("For sale: Car · $5,000 · that's 500 scrap, and the rig holds 100");
    expect(second?.problem).toBe("That's 500 scrap, and the rig holds 100.");
    expect(leaveRig(ctx, w, { stay: ['b'] })).toBeNull();
    expect(saleRows(ctx, w, 'scrap').map((r) => r.problem)).toEqual(
      Array.from({ length: 3 }, () => 'The rig is parked here: get back in first.'),
    );
  });

  it('warn when the rig would be stuck with one, and are gone away from a garage', () => {
    const w = lone();
    w.fleet = [kept(car)];
    expect(saleRows(ctx, w, 'scrap')[0]?.warning).toMatch(
      /^No one is free to drive it.*The rig can’t move until/,
    );
    w.fleet = [];
    expect(saleRows(ctx, w, 'scrap')[0]?.warning).toBeNull();
    w.position = { col: 2, row: 1 };
    expect(saleRows(ctx, w, 'scrap')).toEqual([]);
  });
});
