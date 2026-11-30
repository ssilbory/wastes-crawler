import { describe, expect, it } from 'vitest';
import { act, whyNot } from '../../../../src/game/cwn/combat/actions.ts';
import { aim, attack } from '../../../../src/game/cwn/combat/attack.ts';
import { playSide, settle } from '../../../../src/game/cwn/combat/ai.ts';
import { misled, spiritCombatant } from '../../../../src/game/cwn/combat/spirits.ts';
import type { Combatant, SummonKit } from '../../../../src/game/cwn/combat/types.ts';
import type { SpiritDesign } from '../../../../src/data/schemas/cwn/index.ts';
import { cwn } from '../fixture.ts';
import { battle, fighter, foe, knife, nth, weapon } from './helpers.ts';
import { high, low, s } from './spell-helpers.ts';

// vendor/cwn-srd/ 6.2.3.2 to 6.2.8; Sam's calls, Chrome Wastes summoners.
const design = (id: string, form: string, powers: string[]): SpiritDesign => ({
  id,
  name: id,
  form,
  powers,
});
const DESIGNS = [
  design('wolf', 'physical-form-i', ['violent-will']),
  design('ghost', 'spirit-form-i', []),
  design('titan', 'physical-form-ii', ['violent-will']),
  design('big', 'physical-form-i', ['violent-will', 'curse', 'favor', 'ensnare']),
];
export function kit(patch: Partial<SummonKit> = {}): SummonKit {
  return {
    summon: 1,
    level: 3,
    designs: DESIGNS,
    forms: cwn['spirit-forms'],
    dayEffort: 3,
    effort: 3,
    dayCommitted: 0,
    cha: 0,
    immediate: 0,
    hitDice: 0,
    ...patch,
  };
}
export const summonerOf = (patch: Partial<Combatant> = {}) =>
  fighter('s', { name: 'Sid', level: 3, summon: kit(), ...patch });
export const spiritOf = (who: Combatant, d: SpiritDesign, id = 'sp') =>
  spiritCombatant(d, who, who.summon as SummonKit, id, null, true, 1);

describe('a spirit as a combatant', () => {
  it('has its form’s numbers, and acts on its own', () => {
    const sid = summonerOf();
    const wolf = spiritOf(sid, nth(DESIGNS, 0));
    expect(wolf).toMatchObject({
      name: "Sid's wolf spirit",
      kind: 'spirit',
      side: 'party',
      hp: 5,
      rangedAc: 12,
      traumaTarget: 6,
      morale: null,
      spirit: { summoner: 's', ritual: true, hitDice: 1, form: 'physical', level: 3 },
    });
    expect(wolf.weapons.map((w) => w.id)).toEqual(['spirit-claws']);
    const elder = spiritCombatant(nth(DESIGNS, 0), sid, kit({ level: 5 }), 'e', null, true, 1);
    expect(elder.weapons.map((w) => [w.id, w.melee, w.range])).toEqual([
      ['spirit-claws', true, null],
      ['spirit-bolt', false, { normal: 100, max: 100 }],
    ]);
    const clay = spiritCombatant(
      design('clay', 'physical-form-i', ['flesh-of-clay']),
      sid,
      kit({ level: 5 }),
      'c',
      2,
      false,
      4,
    );
    expect(clay).toMatchObject({
      hp: 2,
      traumaTarget: 99,
      spirit: { ritual: false, readyRound: 4 },
    });
    const b = battle([sid, wolf]);
    expect(whyNot(b, { kind: 'move', actor: wolf.id, toward: true })).toBe(
      'spirits act on their own',
    );
  });

  it('is destroyed at 0 HP and vanishes, and fades if its summoner dies (6.2.3, 6.2.4)', () => {
    const sid = summonerOf();
    const wolf = spiritOf(sid, nth(DESIGNS, 0));
    const g = foe('g', { weapons: [weapon({ hit: 20 })] });
    const b = battle([sid, wolf, g]);
    attack(b, high, g, nth(g.weapons, 0), wolf);
    expect(wolf.status).toBe('destroyed');
    expect(b.log).toContain("Sid's wolf spirit is destroyed and vanishes.");
    const ghost = spiritOf(sid, nth(DESIGNS, 1), 'gh');
    b.combatants.push(ghost);
    sid.status = 'dead';
    settle(b, high);
    expect(ghost.status).toBe('destroyed');
    expect(b.log).toContain("Sid's ghost spirit fades with its summoner.");
  });

  it('in Spirit Form feels only bare hands; Iron Eidolon only Heavy weapons too (6.2.7, 6.2.8)', () => {
    const sid = summonerOf();
    const ghost = spiritOf(sid, nth(DESIGNS, 1));
    const iron = spiritOf(sid, design('iron', 'physical-form-i', ['iron-eidolon']), 'iron');
    const g = foe('g', { band: 'close' });
    const b = battle([sid, ghost, iron, g]);
    const fist = knife({ id: 'unarmed-attack' });
    ghost.band = 'melee';
    g.band = 'melee';
    iron.band = 'melee';
    expect(aim(b, g, weapon(), ghost)).toEqual({
      ok: false,
      reason: 'only bare hands touch a spirit form',
    });
    expect(aim(b, g, fist, ghost).ok).toBe(true);
    expect(aim(b, g, knife(), iron)).toEqual({ ok: false, reason: 'only heavy weapons hurt it' });
    expect(aim(b, g, knife({ heavy: true }), iron).ok).toBe(true);
    expect(aim(b, g, fist, iron).ok).toBe(true);
  });
});

describe('immediate summoning (6.2.3.2)', () => {
  const summon = (designId: string) => ({ kind: 'summon' as const, actor: 's', design: designId });

  it('needs a summoner, the Main action, a design, the level, room, and Effort', () => {
    const sid = summonerOf();
    const b = battle([sid, fighter('a'), foe('g')]);
    expect(whyNot(b, { kind: 'summon', actor: 'a', design: 'wolf' })).toBe('no spirits to call');
    expect(whyNot(b, summon('nope'))).toBe('no such design');
    expect(whyNot(b, summon('titan'))).toBe('Physical Form II needs level 5');
    (sid.summon as SummonKit).effort = 2;
    expect(whyNot(b, summon('big'))).toBe('not enough Summoner Effort');
    (sid.summon as SummonKit).effort = 3;
    (sid.summon as SummonKit).hitDice = 3;
    expect(whyNot(b, summon('wolf'))).toBe('too many hit dice of spirits already');
    (sid.summon as SummonKit).hitDice = 0;
    sid.driving = true;
    expect(whyNot(b, summon('wolf'))).toBe('the driver is busy driving');
    sid.driving = false;
    sid.mainUsed = true;
    expect(whyNot(b, summon('wolf'))).toBe('the Main action is spent');
  });

  it('commits the day’s Effort, each one dearer, and the spirit acts next round', () => {
    const sid = summonerOf();
    const b = battle([sid, foe('g')]);
    expect(act(b, high, summon('wolf'))).toBeNull();
    expect(sid.summon).toMatchObject({ effort: 2, dayCommitted: 1, immediate: 1, hitDice: 1 });
    const wolf = nth(b.combatants, 2);
    expect(wolf).toMatchObject({ id: 's-called-0', spirit: { ritual: false, readyRound: 2 } });
    expect(b.log).toContain("Sid calls up Sid's wolf spirit.");
    sid.mainUsed = false;
    // Cost 1 again, +1 for the earlier one.
    act(b, high, summon('ghost'));
    expect(sid.summon).toMatchObject({ effort: 0, dayCommitted: 3 });
  });

  it('dispels its own spirits, freeing their hit dice (6.2.4)', () => {
    const sid = summonerOf();
    const wolf = spiritOf(sid, nth(DESIGNS, 0));
    (sid.summon as SummonKit).hitDice = 1;
    const other = spiritOf(fighter('o', { summon: kit() }), nth(DESIGNS, 0), 'other');
    const b = battle([sid, wolf, other, foe('g')]);
    expect(whyNot(b, { kind: 'dispel-spirit', actor: 's', spirit: 'other' })).toBe(
      'no spirit of theirs there',
    );
    act(b, high, { kind: 'dispel-spirit', actor: 's', spirit: 'sp' });
    expect(wolf.status).toBe('destroyed');
    expect(sid.summon?.hitDice).toBe(0);
    expect(b.log).toContain("Sid dispels Sid's wolf spirit.");
  });
});

describe('powers that answer', () => {
  it('Mislead turns one advance a round, on a failed Mental save', () => {
    const sid = summonerOf();
    const imp = spiritOf(sid, design('imp', 'spirit-form-i', ['mislead']));
    const g = foe('g');
    const b = battle([sid, imp, g], { turn: 'enemy' });
    expect(misled(b, s([20]), g)).toBe(false);
    expect(misled(b, low, g)).toBe(false);
    b.round = 2;
    act(b, low, { kind: 'move', actor: 'g', toward: true });
    expect(g.band).toBe('far');
    expect(b.log).toContain("Sid's imp spirit leads g astray.");
    expect(misled(battle([g]), low, g)).toBe(false);
  });

  it('Ensnare holds a foe in place', () => {
    const g = foe('g');
    g.spell.snared = true;
    const b = battle([fighter('a'), g], { turn: 'enemy' });
    expect(whyNot(b, { kind: 'move', actor: 'g', toward: true })).toBe('held fast by a snare');
    expect(whyNot(b, { kind: 'charge', actor: 'g', weapon: 0, target: 'a' })).toBe(
      'held fast by a snare',
    );
    expect(whyNot(b, { kind: 'total-defense', actor: 'g' })).toBeNull();
  });

  it('Aura of Destruction sears those who strike it in melee, unless they save', () => {
    const sid = summonerOf();
    const hot = spiritOf(sid, design('hot', 'physical-form-i', ['aura-of-destruction']));
    hot.band = 'melee';
    const g = foe('g', { band: 'melee', hp: 3, weapons: [knife()] });
    const b = battle([sid, hot, g], { turn: 'enemy' });
    attack(b, s([20, 1]), g, nth(g.weapons, 0), hot);
    expect(g.hp).toBe(3);
    attack(b, low, g, nth(g.weapons, 0), hot);
    expect(b.log).toContain("Sid's hot spirit's aura sears g.");
    expect(g.status).toBe('dead');
    const tough = foe('t', { band: 'melee', hp: 30, weapons: [knife()] });
    b.combatants.push(tough);
    attack(b, low, tough, nth(tough.weapons, 0), hot);
    expect(tough.hp).toBe(27);
  });

  it('Myrmidon’s Shield takes a Traumatic Hit for its summoner nearby', () => {
    const sid = summonerOf({ hp: 50, maxHp: 50, traumaTarget: 1 });
    const guard = spiritOf(sid, design('guard', 'physical-form-iii', ['myrmidons-shield']));
    const g = foe('g', { weapons: [weapon({ hit: 30 })] });
    const b = battle([sid, guard, g], { turn: 'enemy' });
    // A hit for 8, Traumatic at x3: Sid takes 8, the guard 24.
    attack(b, high, g, nth(g.weapons, 0), sid);
    expect(sid.hp).toBe(42);
    expect(guard.hp).toBe(16);
    expect(sid.traumatized).toBe(false);
    expect(b.log).toContain("Sid's guard spirit throws itself in front of Sid.");
    guard.band = 'far';
    attack(b, high, g, nth(g.weapons, 0), sid);
    expect(sid.traumatized).toBe(true);
    const plain = foe('p', { weapons: [weapon({ hit: 30, trauma: null })] });
    b.combatants.push(plain);
    attack(b, high, plain, nth(plain.weapons, 0), sid);
  });
});

describe('the foes’ turn', () => {
  it('leaves spirits to act on their own', () => {
    const g = foe('g');
    const enemySpirit = spiritOf(
      fighter('x', { side: 'enemy', summon: kit() }),
      nth(DESIGNS, 1),
      'es',
    );
    const b = battle([fighter('a'), g, enemySpirit], { turn: 'enemy' });
    playSide(b, low);
    expect(b.turn).toBe('party');
  });
});
