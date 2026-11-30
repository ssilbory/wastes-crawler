import { describe, expect, it } from 'vitest';
import { settle } from '../../../../src/game/cwn/combat/ai.ts';
import { spiritsAct } from '../../../../src/game/cwn/combat/spirit-ai.ts';
import { spiritCombatant } from '../../../../src/game/cwn/combat/spirits.ts';
import type { Combatant, SummonKit } from '../../../../src/game/cwn/combat/types.ts';
import type { SpiritDesign } from '../../../../src/data/schemas/cwn/index.ts';
import { cwn } from '../fixture.ts';
import { battle, fighter, foe } from './helpers.ts';
import { high, low, s } from './spell-helpers.ts';
import type { Rng } from '../../../../src/rules/rng.ts';

// vendor/cwn-srd/ 6.2.6, 6.2.8; Sam's calls, Chrome Wastes summoners.
const kit = (level = 3): SummonKit => ({
  summon: 1,
  level,
  designs: [],
  forms: cwn['spirit-forms'],
  dayEffort: 3,
  effort: 3,
  dayCommitted: 0,
  cha: 0,
  immediate: 0,
  hitDice: 0,
});
const sid = (level = 3) => fighter('s', { name: 'Sid', summon: kit(level) });
function spirit(powers: string[], form = 'physical-form-i', who = sid(), id = 'sp'): Combatant {
  const d: SpiritDesign = { id, name: id, form, powers };
  return spiritCombatant(d, who, who.summon as SummonKit, id, null, true, 1);
}
const run = (cs: Combatant[], rng: Rng = high, patch = {}) => {
  const b = battle(cs, patch);
  spiritsAct(b, rng, settle);
  return b;
};

describe('a spirit’s turn', () => {
  it('waits for the round after an immediate summoning', () => {
    const sp = spirit(['favor']);
    (sp.spirit as NonNullable<Combatant['spirit']>).readyRound = 2;
    const a = fighter('a');
    run([sid(), sp, a, foe('g')]);
    expect(a.spell.favor).toBeNull();
  });

  it('mends a badly hurt ally first, at a cost to itself (Merciful Hands)', () => {
    const a = fighter('a', { hp: 4, strain: { taken: 0, room: 2 } });
    const sp = spirit(['merciful-hands']);
    const b = run([sid(), sp, a, foe('g')], s([3, 2]));
    expect(a).toMatchObject({ hp: 7, strain: { taken: 1 } });
    expect(sp.hp).toBe(3);
    expect(b.log).toContain('sp mends a for 3.'.replace('sp', "Sid's sp spirit"));
  });

  it('passes on powers with no one to use them on', () => {
    const sp = spirit(['merciful-hands', 'spirit-whispers']);
    const g = foe('g');
    g.spell.immune = ['spirit-whispers'];
    const b = run([sid(), sp, g]);
    expect(b.log).toEqual([]);
  });

  it('favors an ally, cursing a foe once the favors run out', () => {
    const who = sid();
    const g = foe('g');
    const sp = spirit(['favor', 'curse'], 'physical-form-i', who);
    const b = battle([who, sp, g]);
    spiritsAct(b, high, settle);
    expect(who.spell.favor).toBe(2);
    b.round = 2;
    spiritsAct(b, high, settle);
    expect(g.spell.curse).toEqual({ penalty: 2, until: 9999 });
    b.round = 3;
    const before = b.log.length;
    spiritsAct(b, high, settle);
    expect(b.log.length).toBe(before);
    const w7 = sid(7);
    run([w7, spirit(['favor'], 'physical-form-i', w7)]);
    expect(w7.spell.favor).toBe(4);
  });

  it('whispers to a foe: to turn on its own, or flee if alone; once a fight each', () => {
    const g = foe('g');
    const g2 = foe('g2');
    const sp = spirit(['spirit-whispers']);
    const b = battle([sid(), sp, g, g2]);
    spiritsAct(b, low, settle);
    expect(g.spell.compelled).toBe('attack-ally');
    b.round = 2;
    spiritsAct(b, high, settle);
    expect(b.log).toContain("g2 shrugs off Sid's sp spirit's whispers.");
    const lone = foe('l');
    run([sid(), spirit(['spirit-whispers']), lone], low);
    expect(lone.spell.compelled).toBe('flee');
  });

  it('snares a foe on a failed Evasion save', () => {
    const g = foe('g');
    const sp = spirit(['ensnare']);
    const b = run([sid(), sp, g], s([20]));
    expect(b.log).toContain("g slips Sid's sp spirit's snare.");
    const h = foe('h');
    run([sid(), spirit(['ensnare']), h], low);
    expect(h.spell.snared).toBe(true);
  });

  it('fights with Violent Will, closing in when its claws can’t reach', () => {
    const g = foe('g', { hp: 30, maxHp: 30 });
    const wolf = spirit(['violent-will']);
    run([sid(), wolf, g]);
    expect(wolf.band).toBe('melee');
    g.band = 'melee';
    run([sid(), wolf, g]);
    expect(g.hp).toBeLessThan(30);
    const held = spirit(['violent-will']);
    held.spell.snared = true;
    run([sid(), held, foe('h')]);
    expect(held.band).toBe('close');
    const ghost = spirit([], 'spirit-form-i');
    const b = run([sid(), ghost, foe('i')]);
    expect(b.log).toEqual([]);
  });

  it('stops once the fight is won', () => {
    const g = foe('g', { band: 'melee', hp: 1 });
    const a = spirit(['violent-will'], 'physical-form-i', sid(), 'a1');
    const z = spirit(['violent-will'], 'physical-form-i', sid(), 'a2');
    a.band = 'melee';
    z.band = 'close';
    const b = run([sid(), a, z, g]);
    expect(b.winner).toBe('party');
    expect(z.band).toBe('close');
  });
});
