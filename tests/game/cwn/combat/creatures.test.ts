import { describe, expect, it } from 'vitest';
import { loadWastes } from '../../../../src/data/cwn.ts';
import type { Creature } from '../../../../src/data/schemas/cwn/index.ts';
import { attack, hurt } from '../../../../src/game/cwn/combat/attack.ts';
import { creatureCombatant } from '../../../../src/game/cwn/combat/creatures.ts';
import { applySpell } from '../../../../src/game/cwn/combat/spell-effects.ts';
import { fireFright } from '../../../../src/game/cwn/combat/zombies.ts';
import { cwn, rules } from '../fixture.ts';
import { battle, fighter, knife, nth, weapon } from './helpers.ts';
import { caster, high, low, prep, s } from './spell-helpers.ts';

// Sam's calls, Chrome Wastes foes (8f2).
const content = loadWastes();
const of = (id: string) => content.creatures.find((c) => c.id === id) as Creature;
const foe = (id: string, band: 'close' | 'melee' = 'close') =>
  creatureCombatant(cwn, rules, of(id), 0, band);

describe('a creature as a foe', () => {
  it('with a natural attack: the converted line', () => {
    const t = foe('troll');
    expect(t).toMatchObject({
      name: 'Troll 1',
      kind: 'npc',
      hp: 27,
      rangedAc: 13,
      traumaTarget: 7,
      attacksPerAction: 2,
      morale: 9,
      hackable: false,
      zombie: null,
    });
    expect(t.weapons).toMatchObject([
      { id: 'natural', name: 'Claws', melee: true, shock: { damage: 2, maxAc: 15 } },
    ]);
  });

  it('with weapons and armor: the CWN gear, the line’s bonus on it', () => {
    const boss = foe('orc-warboss');
    const armor = cwn.armor.find((a) => a.id === 'medium-armored-suit');
    expect(boss.rangedAc).toBe(armor?.rangedAc);
    expect(boss.weapons.map((w) => [w.id, w.melee, w.damageBonus])).toEqual([
      ['advanced-big-sword', true, 2],
      ['combat-rifle', false, 2],
    ]);
    const vr = foe('vr-overseer');
    expect(vr).toMatchObject({ hackable: true, soak: 10, zombie: null });
  });

  it('as an undead zombie: twice the hit points, a zombie’s ways', () => {
    expect(foe('cannibal-zombie')).toMatchObject({
      hp: 9,
      morale: 12,
      zombie: { undead: true, infects: true, fearsFire: true, frenzy: false },
    });
  });
});

describe('zombies in a fight', () => {
  it('take half damage from bullets, full from blades', () => {
    const z = foe('trioxin-corpse');
    const a = fighter('a', {
      weapons: [weapon({ hit: 10, trauma: null }), knife({ hit: 10, trauma: null })],
    });
    const b = battle([a, z]);
    attack(b, s([10]), a, nth(a.weapons, 0), z);
    // A heavy pistol's 1d8 at full is 8, halved.
    expect(z.hp).toBe(18 - 4);
    z.band = 'melee';
    a.band = 'melee';
    attack(b, s([10]), a, nth(a.weapons, 1), z);
    expect(z.hp).toBe(14 - 4);
  });

  it('drop to a natural 20, the undead only', () => {
    const z = foe('cannibal-zombie');
    const a = fighter('a', { weapons: [weapon({ hit: 0, trauma: null })] });
    const b = battle([a, z]);
    attack(b, s([20]), a, nth(a.weapons, 0), z);
    expect(b.log).toContain('A head shot drops Cannibal Zombie 1.');
    expect(z.status).toBe('dead');
    // The blow shows the HP it took: all of it.
    expect(b.events?.at(-1)).toMatchObject({ kind: 'hit', target: z.id, amount: z.maxHp });
    const r = foe('rage-zombie');
    attack(battle([a, r]), s([20]), a, nth(a.weapons, 0), r);
    expect(r.hp).toBeGreaterThan(0);
  });

  it('mark operators an infecting bite hits, once each', () => {
    const z = foe('rage-zombie', 'melee');
    const a = fighter('a', { band: 'melee', hp: 50, maxHp: 50, meleeAc: 1 });
    const b = battle([a, z], { turn: 'enemy' });
    attack(b, high, z, nth(z.weapons, 0), a);
    attack(b, high, z, nth(z.weapons, 0), a);
    expect(b.bitten).toEqual(['a']);
    const dog = foe('zombie-dog', 'melee');
    const b2 = battle([fighter('c', { band: 'melee', meleeAc: 1, hp: 50 }), dog]);
    attack(b2, high, dog, nth(dog.weapons, 0), nth(b2.combatants, 0));
    expect(b2.bitten).toBeUndefined();
    const z2 = foe('cannibal-zombie', 'melee');
    const other = foe('orc-raider', 'melee');
    attack(battle([other, z2]), high, z2, nth(z2.weapons, 0), other);
  });

  it('flee fire, or burn in a frenzy at -2 to hit', () => {
    const z = foe('cannibal-zombie');
    const b = battle([fighter('a'), z]);
    fireFright(b, low, z);
    expect(z.status).toBe('fled');
    const y = foe('cannibal-zombie');
    fireFright(b, high, y);
    expect(y.zombie?.frenzy).toBe(true);
    const a = fighter('a', { rangedAc: 4, meleeAc: 4, band: 'melee', hp: 50 });
    y.band = 'melee';
    // A 3 (+1 to hit) reaches AC 4 only without the frenzy's -2.
    attack(battle([a, y]), s([3]), y, nth(y.weapons, 0), a);
    expect(a.hp).toBe(50);
    const t = foe('trioxin-corpse');
    fireFright(b, low, t);
    expect(t.status).toBe('up');
    const gone = foe('cannibal-zombie');
    hurt(b, high, gone, 99, false);
    fireFright(b, low, gone);
    expect(gone.status).toBe('dead');
  });

  it('Arson sets them off', () => {
    const z = foe('cannibal-zombie');
    z.hp = 99;
    const m = caster(['arson']);
    const b = battle([m, z]);
    applySpell({
      b,
      rng: s([20, 1], low),
      caster: m,
      mage: nth([m.mage], 0) as NonNullable<typeof m.mage>,
      spell: prep('arson'),
      target: z,
      day: false,
      order: 'flee',
    });
    expect(z.status).toBe('fled');
  });
});
