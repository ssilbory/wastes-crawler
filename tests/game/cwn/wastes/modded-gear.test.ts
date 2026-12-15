import { describe, expect, it } from 'vitest';
import {
  crewGear,
  gearAt,
  nextSeq,
  rejoinStack,
  setMods,
  splitUnit,
} from '../../../../src/game/cwn/wastes/modded-gear.ts';
import { drone, gearOf, modded, shop, tech } from './mod-helpers.ts';
import { operator, tinyCtx } from './helpers.ts';

const names = (w: ReturnType<typeof shop>) =>
  crewGear(tinyCtx, w).map((g) => `${g.target.kind} ${g.target.item.name}`);

describe('the crew’s gear that takes mods', () => {
  it('lists weapons, suits, drones, and implants, leaving out accessories and grenades', () => {
    const accessory = tinyCtx.data.armor.find((a) => a.kind === 'accessory')?.id as string;
    const grenade = tinyCtx.data.weapons.find((x) => x.id.startsWith('grenade'))?.id as string;
    const item = (kind: 'weapon' | 'armor' | 'gear', id: string) => ({ kind, id, quantity: 1 });
    const w = shop([
      operator('a', {
        inventory: [
          item('weapon', 'rifle'),
          item('weapon', grenade),
          item('weapon', 'nope'),
          item('armor', 'street-leathers'),
          item('armor', accessory),
          item('armor', 'nope'),
          item('gear', 'kit-medkit'),
        ],
        drones: [drone(), drone({ model: 'nope' }), drone({ hp: 0 })],
        cyber: [
          { id: 'gunlink', complication: null },
          { id: 'nope', complication: null },
        ],
      }),
    ]);
    expect(names(w)).toEqual([
      'weapon Rifle',
      'armor Street Leathers',
      'drone Roach',
      'drone Roach',
      'cyber Gunlink',
    ]);
    expect(crewGear(tinyCtx, w).map((g) => g.wrecked)).toEqual([false, false, false, true, false]);
    expect(gearAt(tinyCtx, w, { kind: 'drone', owner: 'a', at: 2 })?.wrecked).toBe(true);
    expect(gearAt(tinyCtx, w, { kind: 'drone', owner: 'a', at: 9 })).toBeNull();
  });

  it('changes the mods of one piece, and drops the field with the last', () => {
    const w = shop([
      tech('a', 1, { drones: [drone(), drone()], cyber: [{ id: 'gunlink', complication: null }] }),
    ]);
    setMods(w, { kind: 'drone', owner: 'a', at: 1 }, [{ id: 'boosted-engine' }]);
    setMods(w, { kind: 'cyber', owner: 'a', at: 0 }, [{ id: 'targeting-processor' }]);
    expect(w.crew[0]?.drones.map((d) => d.mods)).toEqual([undefined, [{ id: 'boosted-engine' }]]);
    expect(w.crew[0]?.cyber[0]?.mods).toEqual([{ id: 'targeting-processor' }]);
    setMods(w, { kind: 'drone', owner: 'a', at: 1 }, []);
    expect(w.crew[0]?.drones[1]).not.toHaveProperty('mods');
  });

  it('orders a new mod after every mod on the gear and the rig', () => {
    const w = shop([tech('a', 1)]);
    expect(nextSeq(w)).toBe(1);
    w.crew = [
      tech('a', 1, {
        inventory: [modded('rifle', 'r', [{ id: 'customized', seq: 4 }, { id: 'autotargeting' }])],
      }),
    ];
    expect(nextSeq(w)).toBe(5);
    w.rig.seq = [0, 7];
    expect(nextSeq(w)).toBe(8);
  });

  it('splits a unit off its stack with a new serial, and puts it back', () => {
    const w = shop([operator('a'), operator('b')]);
    const knives = gearOf(w, 'a', 'weapon');
    expect(knives.target.item.name).toBe('Knife');
    expect(splitUnit(w, knives.place)).toBe('knife-1');
    expect(splitUnit(w, gearOf(w, 'b', 'weapon').place)).toBe('knife-2');
    const lines = () => w.crew[0]?.inventory.filter((i) => i.id === 'knife');
    expect(lines()).toEqual([
      { kind: 'weapon', id: 'knife', quantity: 1 },
      { kind: 'weapon', id: 'knife', quantity: 1, serial: 'knife-1' },
    ]);
    // One already split keeps its serial.
    expect(splitUnit(w, gearOf(w, 'a', 'weapon', 1).place)).toBe('knife-1');
    rejoinStack(w, 'knife-1');
    expect(lines()).toEqual([{ kind: 'weapon', id: 'knife', quantity: 2 }]);
  });

  it('keeps the suit worn when it’s split off or put back, and modded units apart', () => {
    const w = shop([operator('a')]);
    const suit = () => w.crew[0];
    expect(splitUnit(w, gearOf(w, 'a', 'armor').place)).toBe('street-leathers-1');
    expect(suit()).toMatchObject({ worn: 'street-leathers', wornSerial: 'street-leathers-1' });
    const { place } = gearOf(w, 'a', 'armor');
    setMods(w, place, [{ id: 'customized' }]);
    rejoinStack(w, 'street-leathers-1');
    expect(suit()?.wornSerial).toBe('street-leathers-1');
    setMods(w, place, []);
    rejoinStack(w, 'street-leathers-1');
    expect(suit()).toMatchObject({ worn: 'street-leathers' });
    expect(suit()).not.toHaveProperty('wornSerial');
    expect(suit()?.inventory.find((i) => i.kind === 'armor')).toEqual({
      kind: 'armor',
      id: 'street-leathers',
      quantity: 1,
    });
  });
});
