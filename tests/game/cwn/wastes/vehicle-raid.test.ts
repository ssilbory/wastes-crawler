import { describe, expect, it } from 'vitest';
import type { Hideout } from '../../../../src/data/schemas/cwn/index.ts';
import { drivePlan } from '../../../../src/game/cwn/wastes/vehicle-raid.ts';
import { campOf, JACKALS } from '../crawl/raid-helpers.ts';
import { ctx } from './helpers.ts';

const camp = (patch: Partial<Hideout> = {}): Hideout => ({ ...campOf(JACKALS).hideout, ...patch });
const drive = { aboard: 4, waveSize: 4, waveEvery: 2 };
const numbers = (plain: (typeof drive)[], magic: (typeof drive)[]) => ({
  ...ctx,
  content: { ...ctx.content, raids: { ...ctx.content.raids, drive: { plain, magic } } },
});
const withDrive = numbers([drive], [drive]);

describe('a vehicle raid’s foes', () => {
  it('open with the camp’s car, four aboard, then come on foot in waves', () => {
    const plan = drivePlan(withDrive, camp({ vehicle: 'car' }), 10);
    const [first, ...later] = plan.waves ?? [];
    const car = first?.combatants[0];
    expect([car?.kind, car?.name, car?.side, car?.band]).toEqual([
      'vehicle',
      'Car',
      'enemy',
      'close',
    ]);
    const aboard = first?.combatants.filter((c) => c.aboard === car?.id) ?? [];
    expect(aboard).toHaveLength(4);
    expect(aboard.filter((c) => c.driving)).toHaveLength(1);
    expect(later.map((w) => [w.round, w.combatants.length])).toEqual([
      [3, 4],
      [5, 2],
    ]);
    expect(later.flatMap((w) => w.combatants).every((c) => c.aboard === null)).toBe(true);
    expect(plan.runner).toBeUndefined();
    const ids = (plan.waves ?? []).flatMap((w) => w.combatants.map((c) => c.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('puts one on a motorcycle and the rest of the first wave on foot, far when told', () => {
    const plan = drivePlan(withDrive, camp({ vehicle: 'motorcycle' }), 6, 'far');
    const [first, second] = plan.waves ?? [];
    expect(first?.round).toBe(1);
    expect(first?.combatants.map((c) => [c.kind, c.aboard !== null, c.band])).toEqual([
      ['vehicle', false, 'far'],
      ['npc', true, 'far'],
      ['npc', false, 'far'],
      ['npc', false, 'far'],
      ['npc', false, 'far'],
    ]);
    expect([second?.round, second?.combatants.length]).toEqual([3, 2]);
  });

  it('goes by the camp’s depth and world, the last depth’s numbers for deeper camps', () => {
    const one = { aboard: 1, waveSize: 1, waveEvery: 1 };
    const three = { aboard: 3, waveSize: 3, waveEvery: 3 };
    const by = numbers([one, three], [drive]);
    const aboardIn = (id: string) => {
      const first = (drivePlan(by, campOf(id).hideout, 6).waves ?? [])[0];
      return first?.combatants.filter((c) => c.aboard !== null).length;
    };
    expect(aboardIn(JACKALS)).toBe(1);
    // A depth 2 truck seats two, under depth 1's three.
    expect(aboardIn('dust-wolves-camp')).toBe(2);
    expect(aboardIn('mallrats-hideout')).toBe(3);
    expect(aboardIn('ashgrin-camp')).toBe(4);
  });

  it('has no fight with no one left', () => {
    expect(drivePlan(withDrive, camp(), 0)).toEqual({ waves: [] });
  });
});
