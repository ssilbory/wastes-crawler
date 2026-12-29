import { describe, expect, it } from 'vitest';
import type { Battle, Combatant } from '../../../src/game/cwn/combat/types.ts';
import {
  defaultOrders,
  droneRows,
  kitRows,
  kitShown,
  moreTabs,
} from '../../../src/render/foot/foot-more.ts';
import { fighter, knife, weapon } from '../../game/cwn/combat/helpers.ts';
import { rifle, setup } from './setup.ts';

const burst = { damage: { count: 2, sides: 6, modifier: 0 }, shock: 2, state: 'ready' } as const;
const heat = {
  ...{ mod: 'thermal-charge', damage: 1, shock: 1, toxin: 0 },
  ...{ fights: 1, wait: 0, lit: false, rest: 60 },
};

describe('the More window', () => {
  const tabs = (b: Battle, c: Combatant) => moreTabs(b, c).map((t) => t.label);

  it('has a tab for each thing they can do', () => {
    const { b, c } = setup({}, { hackable: true }, [fighter('d', { kind: 'drone', pilot: 'c' })]);
    expect(tabs(b, c)).toEqual(['Kit', 'Drones']);
    c.wands = [{ name: 'Wand', charges: 1 } as never];
    c.reflexes = { uses: 1, move: false, usedRound: null, action: false };
    c.summon = {} as never;
    const verbs = { glitch: { name: 'Glitch', access: 0, checkMod: 0 } };
    c.kit = { cpu: 1, verbs, program: 0, int: 0, penalty: 0, hacker: false };
    expect(tabs(b, c)).toEqual(['Kit', 'Drones', 'Hack', 'Magic', 'Summons', 'Arts']);
  });

  it('reloads every gun, readies mods, and helps the dying', () => {
    const weapons = [
      weapon({ loaded: 1, shockBurst: burst }),
      knife({ shockBurst: burst, heat }),
      knife({ heat: { ...heat, damage: 0 } }),
    ];
    const { b, c } = setup({ weapons }, {}, [fighter('d', { status: 'mortal' })]);
    const rows = kitRows(b, c);
    expect(rows.map((r) => [r.key, r.name, r.detail])).toEqual([
      [null, 'Reload', 'Heavy Pistol 1/8'],
      [null, 'Arm Shock Burst', 'Heavy Pistol: next hit +2d6'],
      [null, 'Arm Shock Burst', 'Knife: next hit +2d6, or +2 Shock on a miss'],
      [null, 'Thermal Charge', 'Knife: +1 damage, +1 Shock this fight'],
      [null, 'Thermal Charge', 'Knife: +1 Shock this fight'],
      [null, 'First aid', 'stabilize d'],
    ]);
    expect(rows.every((r) => r.why === null)).toBe(true);
  });

  it('has each drone attack and move, and a held machine attack', () => {
    const { b, c, t } = setup({}, {}, [
      fighter('d', { kind: 'drone', pilot: 'c', name: 'Roach' }),
      fighter('m', { kind: 'machine', hijackedBy: 'c', name: 'Pitbull' }),
    ]);
    const names = ['Send Roach', 'Roach: move in', 'Roach: move back', 'Send Pitbull'];
    expect(droneRows(b, c, t).map((r) => r.name)).toEqual(names);
    expect(droneRows(b, c, undefined).map((r) => r.name)).toEqual(names.slice(1, 3));
  });

  it('keeps a mod that can’t be used, with why, but nothing else that can’t be done', () => {
    const { b, c } = setup({
      weapons: [
        weapon(),
        knife({ shockBurst: { ...burst, state: 'armed' }, heat: { ...heat, lit: true } }),
      ],
    });
    expect(kitRows(b, c).map((r) => r.name)).toContain('Reload');
    expect(kitShown(b, c).map((r) => [r.name, r.why])).toEqual([
      ['Arm Shock Burst', 'already armed'],
      ['Thermal Charge', 'already lit'],
    ]);
  });
});

describe('the default order', () => {
  it('uses the one in hand of two weapons alike', () => {
    const { b, c, t } = setup({ weapons: [weapon(), weapon(), rifle] });
    const first = (hand: number) => defaultOrders(b, c, t, hand)[0]?.action;
    expect([0, 1, 2].map(first)).toMatchObject(
      [0, 1, 2].map((n) => ({ kind: 'attack', weapon: n })),
    );
  });

  it('falls to another weapon after the orders that need none', () => {
    const { b, c, t } = setup({ weapons: [weapon({ loaded: 0 }), rifle] });
    const open = defaultOrders(b, c, t, 0).filter((x) => x.why === null);
    expect(open.map((x) => x.action.kind).slice(0, 2)).toEqual(['reload', 'move']);
    expect(open.find((x) => x.action.kind === 'attack')?.action).toMatchObject({ weapon: 1 });
  });
});
