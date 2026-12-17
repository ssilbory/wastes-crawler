import { describe, expect, it } from 'vitest';
import { act } from '../../src/game/cwn/combat/actions.ts';
import { board } from '../../src/game/cwn/combat/vehicles.ts';
import {
  commandsFor,
  dyingOf,
  inHand,
  oddsOf,
  ORDER_KEYS,
  ordersFor,
  weaponsOf,
} from '../../src/render/cwn-commands.ts';
import { createRng } from '../../src/rules/rng.ts';
import { battle, fighter, foe, knife, nth, weapon } from '../game/cwn/combat/helpers.ts';

// The numbered orders menu (Sam's ask, 2026-11-29).
const labels = (xs: { label: string }[]) => xs.map((x) => x.label);

describe('orders on foot', () => {
  it('attacks with each weapon at the target, then moves and defends', () => {
    const a = fighter('a', {
      weapons: [
        weapon({ burst: true }),
        knife(),
        weapon({ id: 'bow', name: 'Bow', magazine: null }),
      ],
    });
    const t = foe('t', { name: 'T' });
    const b = battle([a, t]);
    const cmds = commandsFor(b, a, t);
    expect(labels(cmds)).toEqual([
      'Heavy Pistol (d20 +1)',
      'Burst: Heavy Pistol',
      'Reload Heavy Pistol',
      'Knife',
      'Charge: Knife',
      'Bow (d20 +1)',
      'Move in',
      'Move back',
      'Fighting withdrawal',
      'Take cover',
      'Total defense',
    ]);
    expect(cmds.find((c) => c.label === 'Knife')?.why).toBe('not in melee');
    // A charge reaches a foe on foot in the close or melee band only (Range bands).
    expect(cmds.find((c) => c.label === 'Charge: Knife')?.why).toBeNull();
    const charges = (x: typeof t) =>
      labels(commandsFor(battle([a, x]), a, x)).includes('Charge: Knife');
    expect(
      [
        foe('far', { band: 'far' }),
        foe('car', { kind: 'vehicle' }),
        foe('rider', { aboard: 'car' }),
        foe('near', { band: 'melee' }),
      ].map(charges),
    ).toEqual([false, false, false, true]);
    expect(cmds.find((c) => c.label === 'Reload Heavy Pistol')?.why).toBe('nothing to reload');
    expect(labels(commandsFor(b, a, undefined))).toEqual([
      'Reload Heavy Pistol',
      'Move in',
      'Move back',
      'Fighting withdrawal',
      'Take cover',
      'Total defense',
    ]);
  });

  it('stabilizes the dying and flies drones', () => {
    const a = fighter('a', { weapons: [] });
    const d = fighter('d', { kind: 'drone', pilot: 'a', name: 'Bee' });
    const down = fighter('down', { name: 'Kit', status: 'mortal' });
    const t = foe('t');
    const b = battle([a, d, down, t]);
    expect(labels(commandsFor(b, a, t)).slice(5)).toEqual([
      'Stabilize Kit',
      'Bee: attack',
      'Bee: move in',
      'Bee: move back',
    ]);
    expect(labels(commandsFor(b, a, undefined)).slice(6)).toEqual([
      'Bee: move in',
      'Bee: move back',
    ]);
  });
});

describe('orders aboard', () => {
  const road = (band: 'close' | 'extreme' = 'close') => {
    const v = fighter('v', {
      name: 'Rig',
      kind: 'vehicle',
      band,
      weapons: [weapon({ mounted: true })],
    });
    const d = fighter('d', { name: 'D' });
    const g = fighter('g', { gunnery: 4, weapons: [weapon(), knife()] });
    board(v, [d, g]);
    const car = foe('car', { name: 'Car', kind: 'vehicle' });
    const w = foe('w', { name: 'W' });
    return { v, d, g, car, w, b: battle([v, d, g, car, w]) };
  };

  it('gives the driver the stunts, getting away from extreme', () => {
    const { b, d, car, w } = road();
    expect(labels(commandsFor(b, d, car))).toEqual([
      'Close in on Car',
      'Pull back from Car',
      'Ram Car',
      'Bail out of Rig',
    ]);
    expect(labels(commandsFor(b, d, w))).toEqual([
      'Close in on W',
      'Pull back from W',
      'Bail out of Rig',
    ]);
    car.status = 'destroyed';
    expect(labels(commandsFor(b, d, w))).toContain('Run over W');
    w.droneMove = { meters: 20, mode: 'fly' };
    expect(labels(commandsFor(b, d, w))).not.toContain('Run over W');
    expect(labels(commandsFor(b, d, undefined))).toEqual(['Bail out of Rig']);
    const far = road('extreme');
    expect(labels(commandsFor(far.b, far.d, far.car))[1]).toBe('Get away from Car');
  });

  it('gives passengers the mounted guns and their own guns, but no blades', () => {
    const { b, g, car } = road();
    expect(labels(commandsFor(b, g, car))).toEqual([
      'Fire mounted Heavy Pistol (d20 +4)',
      'Reload mounted Heavy Pistol',
      'Heavy Pistol (d20 -3)',
      'Reload Heavy Pistol',
      'Bail out of Rig',
    ]);
    expect(labels(commandsFor(b, g, undefined))).toEqual([
      'Reload mounted Heavy Pistol',
      'Reload Heavy Pistol',
      'Bail out of Rig',
    ]);
    const why = () => commandsFor(b, g, car).find((c) => c.label === 'Reload Heavy Pistol')?.why;
    expect(why()).toBe('nothing to reload');
    nth(g.weapons, 0).loaded = 0;
    expect(why()).toBeNull();
  });

  it('fights on foot once the vehicle is gone', () => {
    const { b, g, v } = road();
    v.status = 'destroyed';
    expect(labels(commandsFor(b, g, undefined))).toContain('Move in');
  });
});

describe('the weapon first, then the orders', () => {
  const gunner = () =>
    fighter('a', {
      weapons: [weapon({ burst: true }), knife(), weapon({ id: 'mod:1' })],
    });

  it('lists each weapon once, then the drones, numbering two of one name', () => {
    const a = gunner();
    const b = battle([a, fighter('d', { kind: 'drone', pilot: 'a', name: 'Bee' }), foe('t')]);
    expect(weaponsOf(commandsFor(b, a, b.combatants[2]))).toEqual([
      { key: 'own:heavy-pistol', name: 'Heavy Pistol 1' },
      { key: 'own:knife', name: 'Knife' },
      { key: 'own:mod:1', name: 'Heavy Pistol 2' },
      { key: 'drone:d', name: 'Bee' },
    ]);
  });

  it('keeps the one picked, and starts with the first', () => {
    const a = gunner();
    const weapons = weaponsOf(commandsFor(battle([a]), a, foe('t')));
    expect(inHand(weapons, 'own:knife')).toBe('own:knife');
    expect(inHand(weapons, undefined)).toBe('own:heavy-pistol');
    expect(inHand(weapons, 'own:gone')).toBe('own:heavy-pistol');
    expect(inHand([], null)).toBeNull();
  });

  it('numbers that weapon’s orders from 1: attack, burst, reload, then the moves', () => {
    const a = gunner();
    const t = foe('t');
    const all = commandsFor(battle([a, t]), a, t);
    const moves = ['Move in', 'Move back', 'Fighting withdrawal', 'Take cover', 'Total defense'];
    expect(labels(ordersFor(all, 'own:heavy-pistol'))).toEqual([
      'Heavy Pistol (d20 +1)',
      'Burst: Heavy Pistol',
      'Reload Heavy Pistol',
      ...moves,
    ]);
    expect(labels(ordersFor(all, 'own:knife'))).toEqual(['Knife', 'Charge: Knife', ...moves]);
    expect(labels(ordersFor(all, null))).toEqual(moves);
  });

  it('offers first aid for one of the dying at a time, so the number keys reach it all', () => {
    const a = gunner();
    const dying = ['Kit', 'Vex'].map((name) => fighter(name, { name, status: 'mortal' }));
    const t = foe('t');
    const b = battle([a, ...dying, foe('x', { status: 'mortal' }), t]);
    expect(dyingOf(b, a).map((d) => d.id)).toEqual(['Kit', 'Vex']);
    const aid = (patient: string | null) =>
      ordersFor(commandsFor(b, a, t), 'own:heavy-pistol', patient).filter((x) => x.group === 'Aid');
    expect(labels(aid(null))).toEqual(['Stabilize Kit']);
    expect(labels(aid('Vex'))).toEqual(['Stabilize Vex']);
    expect(labels(aid('gone'))).toEqual(['Stabilize Kit']);
    const most = ordersFor(commandsFor(b, a, t), 'own:heavy-pistol');
    expect(most.length).toBeLessThanOrEqual(ORDER_KEYS.length);
  });

  it('takes the wheel, a mounted gun, or their own as a weapon aboard', () => {
    const rig = fighter('rig', {
      kind: 'vehicle',
      weapons: [weapon({ mounted: true, name: 'Autocannon' })],
    });
    const [d, g] = [fighter('d'), fighter('g')];
    board(rig, [d, g]);
    const car = foe('car', { kind: 'vehicle' });
    const b = battle([rig, d, g, car]);
    expect(weaponsOf(commandsFor(b, d, car)).map((w) => w.name)).toEqual(['The wheel']);
    expect(weaponsOf(commandsFor(b, g, car)).map((w) => w.name)).toEqual([
      'Mounted Autocannon',
      'Heavy Pistol',
    ]);
  });
});

describe('the mods’ On Turn orders (CWN 3.4.5)', () => {
  const D6 = { count: 2, sides: 6, modifier: 0 };
  const burst = () => ({ damage: D6, shock: 2, state: 'ready' as const });
  const heat = () => ({
    mod: 'thermal-charge',
    damage: 1,
    shock: 2,
    toxin: 0,
    fights: 2,
    wait: 0,
    lit: false,
    rest: 60,
  });
  const blade = () => knife({ shockBurst: burst(), heat: heat() });

  it('come after the weapon’s attacks, saying what they do, and the weapon says they’re on', () => {
    const a = fighter('a', {
      weapons: [blade(), weapon({ burst: true, shockBurst: burst() }), knife({ id: 'k2' })],
    });
    const dying = fighter('d', { name: 'Kit', status: 'mortal' });
    const t = foe('t');
    const b = battle([a, dying, t]);
    const all = () => commandsFor(b, a, t);
    const orders = ordersFor(all(), 'own:knife');
    expect(labels(orders).slice(0, 4)).toEqual([
      'Knife',
      'Charge: Knife',
      'Shock Burst: next hit +2d6, miss +2 Shock',
      'Thermal Charge: +1 damage, +2 Shock this fight',
    ]);
    expect(orders.map((x) => x.why).slice(2, 4)).toEqual([null, null]);
    expect(orders.length).toBeLessThanOrEqual(ORDER_KEYS.length);
    const gun = ordersFor(all(), 'own:heavy-pistol');
    expect(gun.length).toBeLessThanOrEqual(ORDER_KEYS.length);
    expect(labels(gun)).toContain('Shock Burst: next hit +2d6');
    const names = () => weaponsOf(all()).map((w) => w.name);
    expect(names()).toEqual(['Knife 1', 'Heavy Pistol', 'Knife 2']);
    for (const x of orders.slice(2, 4)) act(b, createRng('x'), x.action);
    expect(names()).toEqual(['Lit, armed: Knife 1', 'Heavy Pistol', 'Knife 2']);
    const after = ordersFor(all(), 'own:knife').slice(2, 4);
    expect(after.map((x) => x.why)).toEqual(['already armed', 'already lit']);
  });

  it('leave out damage the mods’ cap has no room for', () => {
    const full = blade();
    if (full.heat) full.heat.damage = 0;
    const a = fighter('a', { weapons: [full] });
    const t = foe('t');
    expect(labels(commandsFor(battle([a, t]), a, t))).toContain(
      'Thermal Charge: +2 Shock this fight',
    );
  });

  it('show for a passenger’s blade, which can’t strike from a vehicle', () => {
    const rig = fighter('rig', { kind: 'vehicle', weapons: [] });
    const [d, g] = [fighter('d', { weapons: [blade()] }), fighter('g', { weapons: [blade()] })];
    board(rig, [d, g]);
    const t = foe('t');
    const b = battle([rig, d, g, t]);
    expect(labels(commandsFor(b, g, t))).toEqual([
      'Shock Burst: next hit +2d6, miss +2 Shock',
      'Thermal Charge: +1 damage, +2 Shock this fight',
      'Bail out of rig',
    ]);
    const groups = commandsFor(b, d, t).map((x) => x.weapon?.key);
    expect(groups).not.toContain('own:knife');
  });

  it('leave out Shock for a blade with none', () => {
    const a = fighter('a', { weapons: [knife({ shock: null, shockBurst: burst() })] });
    const b = battle([a, foe('t')]);
    expect(labels(commandsFor(b, a, undefined))[0]).toBe('Shock Burst: next hit +2d6');
  });
});

describe('odds', () => {
  it('is null when the target can’t be aimed at', () => {
    const a = fighter('a');
    const t = foe('t', { band: 'far' });
    const b = battle([a, t]);
    expect(oddsOf(b, a, knife(), t)).toBeNull();
  });
});
