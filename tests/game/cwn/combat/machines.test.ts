import { describe, expect, it } from 'vitest';
import { loadWastes } from '../../../../src/data/cwn.ts';
import { autoTurn } from '../../../../src/game/cwn/combat/ai.ts';
import { attack } from '../../../../src/game/cwn/combat/attack.ts';
import { machineCombatant } from '../../../../src/game/cwn/combat/foes.ts';
import { checkMorale } from '../../../../src/game/cwn/combat/morale.ts';
import { checkWinner } from '../../../../src/game/cwn/combat/round.ts';
import type { Combatant, CombatWeapon } from '../../../../src/game/cwn/combat/types.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { cwn, rules } from '../fixture.ts';
import { battle, fighter, nth } from './helpers.ts';

const roach = nth(
  loadWastes().machines.filter((m) => m.id === 'feral-roach'),
  0,
);
const roachAt = (i: number, band: Combatant['band'] = 'close') =>
  machineCombatant(cwn, rules.drones, roach, i, band);

describe('feral roaches (Sam’s call: Machines)', () => {
  it('bite in melee for 1d2, lethal, with no Shock, Trauma, or ammo', () => {
    const r = roachAt(0);
    expect(r.weapons).toEqual([
      {
        id: 'bite',
        name: 'Bite',
        melee: true,
        hit: 2,
        damage: { count: 1, sides: 2, modifier: 0 },
        damageBonus: 0,
        shockBonus: 0,
        shock: null,
        trauma: null,
        traumaBonus: 0,
        vsMachines: false,
        heavy: false,
        mounted: false,
        nonLethal: false,
        range: null,
        twoHanded: false,
        burst: false,
        magazine: null,
        loaded: null,
        quickReload: false,
      },
    ]);
  });

  it('close into melee and land a bite', () => {
    const r = roachAt(0);
    const a = fighter('a', { band: 'melee', hp: 5, maxHp: 5, meleeAc: 10 });
    const b = battle([a, r], { turn: 'enemy' });
    autoTurn(b, scriptedRng([15, 2]), r);
    expect(r.band).toBe('melee');
    expect(b.log).toEqual([
      'Feral Roach 1 moves in to melee range.',
      'Feral Roach 1 hits a with Bite for 2.',
    ]);
    expect(a.hp).toBe(3);
  });

  it('take Blind’s -4 to their bites (4.3.4)', () => {
    const r = roachAt(0, 'melee');
    r.blinded = true;
    const a = fighter('a', { band: 'melee', meleeAc: 10 });
    const b = battle([a, r]);
    // 11 + 2 would hit AC 10; Blind's -4 makes it a miss.
    attack(b, scriptedRng([11]), r, r.weapons[0] as CombatWeapon, a);
    expect(b.log).toEqual(['Feral Roach 1 misses a with Bite.']);
  });

  it('carry a Morale score only when the machine has one (CWN 5.2.0)', () => {
    const fearless = { ...roach };
    delete fearless.morale;
    expect(roachAt(0).morale).toBe(6);
    expect(machineCombatant(cwn, rules.drones, fearless, 0, 'close').morale).toBeNull();
  });

  it('break as a group on a failed check, and the crew wins (CWN 5.2.1)', () => {
    const [r1, r2, r3] = [0, 1, 2].map((i) => roachAt(i)) as [Combatant, Combatant, Combatant];
    r1.status = 'destroyed';
    const b = battle([fighter('a'), r1, r2, r3]);
    // A destroyed machine counts as the first death (Sam's call); 2 + 3 holds against Morale 6.
    checkMorale(b, scriptedRng([2, 3]));
    expect([r2.status, r3.status]).toEqual(['up', 'up']);
    expect(b.moraleChecked.firstDeath).toBe(true);
    r2.status = 'destroyed';
    checkMorale(b, scriptedRng([3, 3]));
    expect(r3.status).toBe('fled');
    checkWinner(b);
    expect(b.winner).toBe('party');
  });
});
