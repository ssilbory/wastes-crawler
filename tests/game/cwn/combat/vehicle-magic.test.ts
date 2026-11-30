import { describe, expect, it } from 'vitest';
import { act, whyNot } from '../../../../src/game/cwn/combat/actions.ts';
import { attack } from '../../../../src/game/cwn/combat/attack.ts';
import { creatureGroup } from '../../../../src/game/cwn/combat/creatures.ts';
import { possessed, stalled } from '../../../../src/game/cwn/combat/possession.ts';
import { applySpell } from '../../../../src/game/cwn/combat/spell-effects.ts';
import { spiritsAct } from '../../../../src/game/cwn/combat/spirit-ai.ts';
import { settle } from '../../../../src/game/cwn/combat/ai.ts';
import { spiritCombatant } from '../../../../src/game/cwn/combat/spirits.ts';
import type { Combatant, SummonKit } from '../../../../src/game/cwn/combat/types.ts';
import { board, ram, vehicleCombatant } from '../../../../src/game/cwn/combat/vehicles.ts';
import { vehicleStats } from '../../../../src/game/cwn/vehicles.ts';
import { loadWastes } from '../../../../src/data/cwn.ts';
import { magicRulesProblems } from '../../../../src/data/cwn-check.ts';
import type { Creature } from '../../../../src/data/schemas/cwn/index.ts';
import { cwn, rules } from '../fixture.ts';
import { battle, fighter, nth, weapon } from './helpers.ts';
import { caster, high, low, prep, s } from './spell-helpers.ts';

// Sam's house vehicle magic (8g; docs/rules-adaptation.md, Chrome Wastes vehicle magic).
const car = (id: string, side: Combatant['side'] = 'party') => {
  const stats = vehicleStats(cwn, rules.vehicles, {
    model: 'car',
    fittings: [],
    weapons: ['rifle'],
  });
  return vehicleCombatant(cwn, stats, ['rifle'], stats.hp, id, id, side);
};
const cast = (
  b: ReturnType<typeof battle>,
  m: Combatant,
  spell: string,
  t: Combatant,
  rng = high,
) =>
  applySpell({
    b,
    rng,
    caster: m,
    mage: m.mage as NonNullable<Combatant['mage']>,
    spell: prep(spell),
    target: t,
    day: false,
    order: 'flee',
  });

describe('vehicle spells', () => {
  it('are house spells a mage can learn, aimed only at vehicles of the right side', () => {
    expect(cwn.spells.find((x) => x.id === 'rust-bolt')?.source.section).toBe('house');
    const clash = { ...cwn, spells: [...cwn.spells, nth(cwn.spells, 0)] };
    expect(magicRulesProblems(clash, rules.magic)).toEqual(['house/spells: arson is listed twice']);
    const m = caster(['rust-bolt', 'iron-hide']);
    const mine = car('mine');
    const theirs = car('theirs', 'enemy');
    const g = fighter('g', { side: 'enemy', kind: 'npc' });
    const b = battle([m, mine, theirs, g]);
    const go = (spell: string, target: string) =>
      whyNot(b, { kind: 'cast', actor: m.id, spell, target });
    expect(go('rust-bolt', 'g')).toBe('cast it at a vehicle');
    expect(go('rust-bolt', 'mine')).toBe('cast it at a foe vehicle');
    expect(go('iron-hide', 'theirs')).toBe('cast it at your own vehicle');
    expect(go('rust-bolt', 'theirs')).toBeNull();
    theirs.status = 'destroyed';
    expect(go('rust-bolt', 'theirs')).toBe('cast it at a vehicle');
  });

  it('Rust Bolt eats through Armor whatever the immunity', () => {
    const m = caster(['rust-bolt']);
    const t = { ...car('t', 'enemy'), immunity: 'tank' as const };
    const b = battle([m, t]);
    cast(b, m, 'rust-bolt', t);
    // A d8 a spell level (three at third), full, less Armor 6.
    expect(t.hp).toBe(30 - 18);
    expect(b.log.at(-1)).toBe('Rust eats into t for 18.');
  });

  it('Engine Hex and Road Curse: the driver saves, or the engine stalls and the wheel fights them', () => {
    const m = caster(['engine-hex', 'road-curse']);
    const t = car('t', 'enemy');
    const driver = fighter('d', { side: 'enemy', kind: 'npc' });
    board(t, [driver]);
    const b = battle([m, t, driver]);
    cast(b, m, 'engine-hex', t, high);
    expect(b.log.at(-1)).toBe("t's driver keeps the engine turning.");
    cast(b, m, 'engine-hex', t, low);
    expect(stalled(b, t)).toBe(true);
    b.round = 3;
    expect(stalled(b, t)).toBe(false);
    cast(b, m, 'road-curse', t, high);
    expect(t.spell.driveBonus).toBe(0);
    cast(b, m, 'road-curse', t, low);
    expect(t.spell.driveBonus).toBe(-2);
    const empty = car('e', 'enemy');
    cast(battle([m, empty]), m, 'engine-hex', empty, high);
    expect(empty.spell.stalledUntil).toBe(2);
  });

  it('a stalled vehicle is a sitting target and can’t ram', () => {
    const v = car('v');
    const a = fighter('a', { skills: { drive: 1 } });
    board(v, [a]);
    const t = car('t', 'enemy');
    const g = fighter('g', { side: 'enemy', kind: 'npc' });
    board(t, [g]);
    const b = battle([v, a, t, g]);
    v.spell.stalledUntil = 1;
    expect(whyNot(b, { kind: 'ram', actor: 'a', target: 't' })).toBe('the engine has stalled');
    const shooter = fighter('s', {
      side: 'enemy',
      weapons: [weapon({ hit: 0, vsMachines: true, heavy: true })],
    });
    b.combatants.push(shooter);
    // Moving it'd be AC 11 + Drive 1; stalled, 11 - 4 = 7: an 8 hits.
    attack(b, s([8, 1]), shooter, nth(shooter.weapons, 0), v);
    expect(b.log.at(-1)).toMatch(/^s hits v/);
  });

  it('Sure Wheel and Wheelspeed help the driver; Road Curse hurts', () => {
    const m = caster(['sure-wheel', 'wheelspeed', 'iron-hide', 'mend-machine']);
    const v = car('v');
    const b = battle([m, v]);
    cast(b, m, 'sure-wheel', v);
    cast(b, m, 'wheelspeed', v);
    cast(b, m, 'iron-hide', v);
    expect(v).toMatchObject({ speed: 2, armor: 9, spell: { driveBonus: 2 } });
    v.hp = 20;
    cast(b, m, 'mend-machine', v);
    expect(v.hp).toBe(30);
    expect(b.log.at(-1)).toBe('v knits back together for 10.');
    v.hp = 29;
    cast(b, m, 'mend-machine', v);
    expect(v.hp).toBe(30);
  });

  it('count in a ram’s opposed check', () => {
    const v = car('v');
    const a = fighter('a', { skills: { drive: 0 } });
    board(v, [a]);
    const t = car('t', 'enemy');
    const g = fighter('g', { side: 'enemy', kind: 'npc', skills: { drive: 0 } });
    board(t, [g]);
    const b = battle([v, a, t, g]);
    v.spell.driveBonus = 2;
    // Both roll 7; the bonus wins it.
    ram(b, s([4, 3, 4, 3]), a, t);
    expect(t.hp).toBeLessThan(30);
  });
});

describe('road forms and the machine spirit', () => {
  const kit = (): SummonKit => ({
    summon: 2,
    level: 5,
    designs: [],
    forms: cwn['spirit-forms'],
    dayEffort: 4,
    effort: 4,
    dayCommitted: 0,
    cha: 0,
    immediate: 0,
    hitDice: 0,
  });

  it('a road form’s claws hurt vehicles as heavy weapons do', () => {
    const who = fighter('s', { summon: kit() });
    const bike = spiritCombatant(
      { id: 'h', name: 'Howler', form: 'road-form-i', powers: ['violent-will'] },
      who,
      who.summon as SummonKit,
      'h',
      null,
      true,
      1,
    );
    expect(bike.weapons.every((w) => w.heavy)).toBe(true);
    expect(bike).toMatchObject({ hp: 10, rangedAc: 15 });
  });

  it('a machine spirit rides in its summoner’s vehicle: AC, Speed, and its guns’ aim', () => {
    const v = car('v');
    const who = fighter('s', { summon: kit(), skills: { drive: 0 } });
    board(v, [who]);
    const ghost = spiritCombatant(
      { id: 'g', name: 'Gremlin', form: 'spirit-form-i', powers: ['ghost-in-the-machine'] },
      who,
      who.summon as SummonKit,
      'g',
      null,
      true,
      1,
    );
    expect(ghost.aboard).toBe('v');
    const b = battle([v, who, ghost]);
    expect(possessed(b, 'v')).toBe(true);
    ghost.status = 'destroyed';
    expect(possessed(b, 'v')).toBe(false);
    ghost.status = 'up';
    const shooter = fighter('x', {
      side: 'enemy',
      weapons: [weapon({ hit: 0, vsMachines: true, heavy: true })],
    });
    b.combatants.push(shooter);
    b.turn = 'enemy';
    // AC 11 + 0 Drive + 2 for the ghost: a 12 misses.
    attack(b, s([12]), shooter, nth(shooter.weapons, 0), v);
    expect(b.log.at(-1)).toMatch(/^x misses v/);
    const foot = fighter('f', { summon: kit() });
    const loose = spiritCombatant(
      { id: 'l', name: 'L', form: 'spirit-form-i', powers: ['ghost-in-the-machine'] },
      foot,
      foot.summon as SummonKit,
      'l',
      null,
      true,
      1,
    );
    expect(loose.aboard).toBeNull();
  });

  it('steadies the mounted guns and speeds the driver', () => {
    const v = car('v');
    const gunner = fighter('a', { gunnery: 0 });
    const who = fighter('s', { summon: kit(), skills: { drive: 0 } });
    board(v, [who, gunner]);
    const ghost = spiritCombatant(
      { id: 'g', name: 'G', form: 'spirit-form-i', powers: ['ghost-in-the-machine'] },
      who,
      who.summon as SummonKit,
      'g',
      null,
      true,
      1,
    );
    const target = fighter('t', { side: 'enemy', kind: 'npc', rangedAc: 12, hp: 50, maxHp: 50 });
    const b = battle([v, who, gunner, ghost, target]);
    // A mounted rifle at +0, an 11, +1 for the ghost, -4 out of a moving vehicle's window doesn't apply to mounts.
    act(b, s([11]), { kind: 'fire-mount', actor: 'a', mount: 0, target: 't' });
    expect(target.hp).toBeLessThan(50);
    const t = car('t2', 'enemy');
    const g = fighter('g2', { side: 'enemy', kind: 'npc', skills: { drive: 0 } });
    board(t, [g]);
    b.combatants.push(t, g);
    ram(b, s([4, 3, 4, 3]), who, t);
    expect(t.hp).toBeLessThan(30);
  });

  it('a machine spirit sits out its turn', () => {
    const v = car('v');
    const who = fighter('s', { summon: kit() });
    board(v, [who]);
    const ghost = spiritCombatant(
      {
        id: 'g',
        name: 'G',
        form: 'physical-form-i',
        powers: ['ghost-in-the-machine', 'violent-will'],
      },
      who,
      who.summon as SummonKit,
      'g',
      null,
      true,
      1,
    );
    const g = fighter('e', { side: 'enemy', kind: 'npc', band: 'close' });
    const b = battle([v, who, ghost, g]);
    spiritsAct(b, high, settle);
    expect(b.log).toEqual([]);
  });
});

describe('foe road casters', () => {
  const content = loadWastes();
  const of = (id: string) => content.creatures.find((c) => c.id === id) as Creature;

  it('cast vehicle spells, and bring road and machine spirits', () => {
    const witch = nth(creatureGroup(cwn, rules, of('road-witch'), 0, 'close'), 0);
    expect(witch.mage?.prepared.map((p) => p.id)).toEqual([
      'engine-hex',
      'rust-bolt',
      'road-curse',
    ]);
    const caller = creatureGroup(cwn, rules, of('wheel-caller'), 0, 'close');
    expect(caller.map((c) => c.name)).toEqual([
      'Wheel Caller 1',
      "Wheel Caller 1's Howler spirit",
      "Wheel Caller 1's Gremlin spirit",
    ]);
    expect(nth(caller, 1).weapons.every((w) => w.heavy)).toBe(true);
  });
});
