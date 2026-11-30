import { describe, expect, it } from 'vitest';
import { loadWastes } from '../../../../src/data/cwn.ts';
import type { Creature } from '../../../../src/data/schemas/cwn/index.ts';
import { act, whyNot } from '../../../../src/game/cwn/combat/actions.ts';
import { autoTurn } from '../../../../src/game/cwn/combat/ai.ts';
import { creatureCombatant, creatureGroup } from '../../../../src/game/cwn/combat/creatures.ts';
import { foeMagic } from '../../../../src/game/cwn/combat/foe-magic.ts';
import { applySpell } from '../../../../src/game/cwn/combat/spell-effects.ts';
import { spiritCombatant } from '../../../../src/game/cwn/combat/spirits.ts';
import type { Combatant, SummonKit } from '../../../../src/game/cwn/combat/types.ts';
import { cwn, rules } from '../fixture.ts';
import { battle, fighter, nth } from './helpers.ts';
import { caster, high, low, prep, s } from './spell-helpers.ts';

// vendor/cwn-srd/ 6.1.3.5 Dispel, 6.2.4 banishing; Sam's calls, Chrome Wastes foes (8f3).
const content = loadWastes();
const of = (id: string) => content.creatures.find((c) => c.id === id) as Creature;
const foe = (id: string) => creatureCombatant(cwn, rules, of(id), 0, 'close');

describe('foe casters', () => {
  it('are built with their spells, spirits, or arts', () => {
    const wiz = foe('master-wizard');
    expect(wiz.mage).toMatchObject({ cast: 2, level: 8, effort: 4, int: 0 });
    expect(wiz.mage?.prepared.map((p) => p.id)).toEqual([
      'dispel',
      'blastwave',
      'paralysis',
      'slow',
    ]);
    const group = creatureGroup(cwn, rules, of('spirit-caller'), 0, 'close');
    expect(group.map((c) => c.kind)).toEqual(['npc', 'spirit', 'spirit']);
    expect(nth(group, 1)).toMatchObject({ side: 'enemy', spirit: { summoner: 'spirit-caller-0' } });
    expect(nth(group, 0).summon?.hitDice).toBe(2);
    expect(creatureGroup(cwn, rules, of('troll'), 0, 'close')).toHaveLength(1);
    expect(foe('graced-duelist').graced).toMatchObject({
      pavis: true,
      vitality: true,
      instinct: 2,
    });
    expect(foe('graced-brawler').graced).toMatchObject({ pavis: false, instinct: 1 });
    expect(foe('troll')).toMatchObject({ mage: null, summon: null, graced: null });
    const warded = { ...of('graced-brawler'), arts: ['occult-pavis'] };
    expect(creatureCombatant(cwn, rules, warded, 0, 'close').graced?.instinct).toBeNull();
    const odd = { ...of('petty-mage'), mage: { cast: 1, effort: 1, spells: ['cloak', 'blast'] } };
    expect(creatureCombatant(cwn, rules, odd, 0, 'close').mage?.prepared.map((p) => p.id)).toEqual([
      'blast',
    ]);
  });

  it('a mage casts the first spell that reaches, then fights when its Effort runs out', () => {
    const m = foe('petty-mage');
    const a = fighter('a', { hp: 40, maxHp: 40 });
    const b = battle([a, m], { turn: 'enemy' });
    autoTurn(b, high, m);
    expect(b.log.some((l) => l.startsWith('Hedge Mage 1 casts Blast at a'))).toBe(true);
    m.mainUsed = false;
    (m.mage as NonNullable<Combatant['mage']>).effort = 0;
    expect(foeMagic(b, m, () => true)).toBe(false);
    m.mainUsed = true;
    expect(foeMagic(b, m, () => true)).toBe(false);
    expect(foeMagic(b, foe('troll'), () => true)).toBe(false);
  });

  it('Dispels the crew’s spells first, and casts Compulsion with an order', () => {
    const sorc = foe('skilled-sorcerer');
    const a = fighter('a');
    a.spell.bless = 5;
    const b = battle([a, sorc], { turn: 'enemy' });
    let taken: unknown = null;
    foeMagic(b, sorc, (x) => {
      taken = x;
      return true;
    });
    expect(taken).toMatchObject({ kind: 'cast', spell: 'dispel', target: 'a' });
    for (const patch of [
      { haste: { until: 9, usedRound: null } },
      { precog: true },
      { favor: 2 },
    ]) {
      const x = fighter('x');
      Object.assign(x.spell, patch);
      const s2 = foe('skilled-sorcerer');
      foeMagic(battle([x, s2], { turn: 'enemy' }), s2, (y) => {
        taken = y;
        return true;
      });
      expect(taken).toMatchObject({ spell: 'dispel', target: 'x' });
    }
    const arch = foe('arch-mage');
    (arch.mage as NonNullable<Combatant['mage']>).prepared = [prep('compulsion')];
    foeMagic(battle([fighter('x'), fighter('y'), arch], { turn: 'enemy' }), arch, (x) => {
      taken = x;
      return true;
    });
    expect(taken).toMatchObject({ spell: 'compulsion', order: 'attack-ally' });
  });

  it('a summoner banishes the crew’s spirits', () => {
    const sum = foe('street-summoner');
    const who = fighter('s', { summon: { ...(sum.summon as SummonKit) } });
    const wolf = spiritCombatant(
      nth(of('street-summoner').summoner?.spirits ?? [], 0),
      who,
      who.summon as SummonKit,
      'w',
      null,
      true,
      1,
    );
    const b = battle([who, wolf, sum], { turn: 'enemy' });
    let taken: unknown = null;
    foeMagic(b, sum, (x) => {
      taken = x;
      return true;
    });
    expect(taken).toEqual({ kind: 'banish', actor: sum.id, spirit: 'w' });
    expect(foeMagic(b, sum, () => false)).toBe(false);
  });
});

describe('banishing (6.2.4)', () => {
  const setup = () => {
    const caller = creatureGroup(cwn, rules, of('spirit-caller'), 0, 'close');
    const kit: SummonKit = { ...(nth(caller, 0).summon as SummonKit), cha: 1, effort: 2 };
    const sid = fighter('s', { name: 'Sid', summon: kit });
    return {
      sid,
      kit,
      foeSummoner: nth(caller, 0),
      spirit: nth(caller, 1),
      b: battle([sid, ...caller]),
    };
  };

  it('needs Effort, a foe spirit, and thirty meters', () => {
    const { sid, kit, spirit, b } = setup();
    const banish = { kind: 'banish' as const, actor: 's', spirit: spirit.id };
    expect(whyNot(b, { ...banish, spirit: 's' })).toBe('no foe spirit there');
    spirit.band = 'far';
    expect(whyNot(b, banish)).toBe('too far to banish');
    spirit.band = 'close';
    kit.effort = 0;
    expect(whyNot(b, banish)).toBe('no Summoner Effort left');
    kit.effort = 2;
    expect(whyNot(b, banish)).toBeNull();
    sid.mainUsed = true;
    expect(whyNot(b, banish)).toBe('the Main action is spent');
  });

  it('an opposed Cha/Summon check; a d8 a Summon level on a win', () => {
    const { kit, spirit, b } = setup();
    const hp = spirit.hp;
    act(b, s([6, 6, 1, 1, 1, 1]), { kind: 'banish', actor: 's', spirit: spirit.id });
    expect(kit).toMatchObject({ effort: 1, dayCommitted: 1 });
    expect(spirit.hp).toBe(hp - 2);
    expect(b.log.at(-1)).toBe("Sid tears at Spirit Caller 1's Reaver spirit for 2.");
  });

  it('fails on a tie, and an uncontrolled spirit resists at its hit dice +2', () => {
    const { foeSummoner, spirit, b } = setup();
    act(b, s([1, 1, 6, 6]), { kind: 'banish', actor: 's', spirit: spirit.id });
    expect(b.log.at(-1)).toBe("Sid tries to banish Spirit Caller 1's Reaver spirit, and it holds.");
    foeSummoner.status = 'dead';
    const sid = nth(b.combatants, 0);
    sid.mainUsed = false;
    (sid.summon as SummonKit).summon = 0;
    act(b, s([6, 6, 1, 1, 1]), { kind: 'banish', actor: 's', spirit: nth(b.combatants, 3).id });
    expect(b.log.at(-1)).toMatch(/for 1\.$/);
  });
});

describe('Dispel’s opposed check (6.1.3.5)', () => {
  it('meets the strongest caster whose spells the target bears, if as strong', () => {
    const m = caster(['curse', 'dispel']);
    const t = fighter('t', { side: 'enemy', kind: 'npc' });
    const b = battle([m, t]);
    const cast = (spell: string, rng = high, mage = m.mage) =>
      applySpell({
        b,
        rng,
        caster: m,
        mage: mage as NonNullable<typeof mage>,
        spell: prep(spell),
        target: t,
        day: false,
        order: 'flee',
      });
    cast('curse', low);
    expect(t.spell.laidBy).toEqual({ cast: 1, int: 0 });
    cast('curse', low, { ...(m.mage as NonNullable<typeof m.mage>), cast: 0 });
    expect(t.spell.laidBy).toEqual({ cast: 1, int: 0 });
    // A tie holds.
    cast('dispel', s([3, 3, 3, 3]));
    expect(b.log.at(-1)).toBe('The spells on t hold against the Dispel.');
    cast('dispel', s([6, 6, 1, 1]));
    expect(t.spell).toMatchObject({ curse: null, laidBy: null });
    t.spell.curse = { penalty: 1, until: 9 };
    t.spell.laidBy = { cast: 0, int: 0 };
    cast('dispel');
    expect(t.spell.curse).toBeNull();
  });
});
