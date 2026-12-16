import { describe, expect, it } from 'vitest';
import type { FittedMod, Operator } from '../../../../src/data/schemas/cwn/index.ts';
import type { Biomonitor } from '../../../../src/game/cwn/combat/gear-kit.ts';
import { hurt } from '../../../../src/game/cwn/combat/harm.ts';
import { operatorCombatant } from '../../../../src/game/cwn/combat/setup.ts';
import { scriptedRng as s } from '../../../helpers/scripted-rng.ts';
import { cwn, rules } from '../fixture.ts';
import { operator } from '../wastes/helpers.ts';
import { drone, modded } from '../wastes/mod-helpers.ts';
import { battle, fighter, foe, nth } from './helpers.ts';

// vendor/cwn-srd/ 3.3.4 Biostabilizing, and what the combat mods bring to a fight (3.4.5).
const suit = (patch: Partial<Biomonitor> = {}): Biomonitor => ({
  mod: 'biostabilizing',
  bonus: 2,
  difficulty: 8,
  tried: false,
  rest: 60,
  ...patch,
});

describe('Biostabilizing (3.3.4)', () => {
  it('stabilizes the wearer on 2d6+2 against 8 as they fall, once', () => {
    const c = fighter('a', { biomonitor: suit() });
    const b = battle([c, foe('g')]);
    hurt(b, s([3, 3]), c, 99, false);
    expect(c).toMatchObject({ status: 'stable', biomonitor: { tried: true } });
    expect(b.log).toEqual([
      'a is mortally wounded.',
      "a's suit floods them with trauma drugs: stable.",
    ]);
    Object.assign(c, { status: 'up', hp: 5 });
    hurt(b, s([]), c, 99, false);
    expect(c.status).toBe('mortal');
  });

  it('may fail, and leaves them dying', () => {
    const c = fighter('a', { biomonitor: suit() });
    const b = battle([c, foe('g')]);
    hurt(b, s([3, 2]), c, 99, false);
    expect([c.status, c.fellRound]).toEqual(['mortal', 1]);
    expect(b.log.at(-1)).toBe("a's suit floods them with trauma drugs, to no effect.");
  });

  it('keeps its try when they aren’t Mortally Wounded', () => {
    const down = fighter('a', { biomonitor: suit() });
    hurt(battle([down, foe('g')]), s([]), down, 99, true);
    const frail = fighter('a', { biomonitor: suit(), frail: true });
    hurt(battle([frail, foe('g')]), s([]), frail, 99, false);
    expect([down, frail].map((c) => [c.status, c.biomonitor?.tried])).toEqual([
      ['down', false],
      ['dead', false],
    ]);
  });
});

describe('the mods on an operator’s gear', () => {
  const blade = (...mods: FittedMod[]) => modded('sword', 's1', mods);
  const leathers = (...mods: FittedMod[]) => ({
    kind: 'armor' as const,
    id: 'street-leathers',
    quantity: 1,
    serial: 'a1',
    mods,
  });
  const ready = (inventory: Operator['inventory'], patch: Partial<Operator> = {}) =>
    operatorCombatant(
      cwn,
      rules,
      operator('a', { inventory, worn: 'street-leathers', wornSerial: 'a1', ...patch }),
      'close',
    );

  it('come to the fight with what they have left', () => {
    const c = ready([
      blade({ id: 'shock-burst' }, { id: 'thermal-charge', used: { times: 2, minutes: 20 } }),
      leathers({ id: 'biostabilizing' }),
    ]);
    expect(nth(c.weapons, 0)).toMatchObject({
      shockBurst: { damage: { count: 2, sides: 6, modifier: 0 }, shock: 2, state: 'ready' },
      heat: { fights: 0, wait: 20, lit: false },
    });
    expect(c.biomonitor).toEqual(suit());
  });

  it('do nothing once lapsed, and the suit only when worn and rested', () => {
    const lapsed = { days: 1 };
    const c = ready([
      blade({ id: 'shock-burst', ...lapsed }, { id: 'thermal-charge', ...lapsed }),
      leathers({ id: 'biostabilizing', ...lapsed }),
    ]);
    expect(nth(c.weapons, 0).shockBurst).toBeUndefined();
    expect(nth(c.weapons, 0).heat).toBeUndefined();
    expect(c.biomonitor).toBeNull();
    const fresh = leathers({ id: 'biostabilizing' });
    const off = { worn: null } as Partial<Operator>;
    expect(ready([fresh], off).biomonitor).toBeNull();
    const tried = leathers({ id: 'biostabilizing', used: { times: 1, minutes: 5 } });
    expect(ready([tried]).biomonitor).toBeNull();
    const week = leathers({ id: 'biostabilizing' }, { id: 'customized', days: 7 });
    expect(ready([week]).biomonitor).toBeNull();
  });

  it('don’t come with a drone', () => {
    const c = ready([], { drones: [drone()] });
    expect(c.weapons.every((w) => !w.shockBurst && !w.heat)).toBe(true);
  });
});
