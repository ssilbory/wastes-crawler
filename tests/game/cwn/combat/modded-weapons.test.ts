import { describe, expect, it } from 'vitest';
import type { ModRules, Operator, OperatorItem } from '../../../../src/data/schemas/cwn/index.ts';
import { attack } from '../../../../src/game/cwn/combat/attack.ts';
import {
  droneCombatant,
  operatorCombatant,
  operatorWeapons,
} from '../../../../src/game/cwn/combat/setup.ts';
import { npcCombatant } from '../../../../src/game/cwn/combat/foes.ts';
import { droneStats } from '../../../../src/game/cwn/drones.ts';
import { droneSheet } from '../../../../src/game/cwn/sheet.ts';
import { careKey, maintainCyber } from '../../../../src/game/cwn/wastes/care.ts';
import { scouts } from '../../../../src/game/cwn/wastes/scout.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { cwn, rules } from '../fixture.ts';
import { operator, tinyCtx } from '../wastes/helpers.ts';
import { battle, fighter, foe, knife, nth } from './helpers.ts';

const WEEK = 7;
const modded = (id: string, serial: string, mods: OperatorItem['mods']): OperatorItem => ({
  kind: 'weapon',
  id,
  quantity: 1,
  serial,
  mods: mods ?? [],
});
const lines = (inventory: OperatorItem[], cyber: Operator['cyber'] = []) =>
  operatorWeapons(cwn, rules.mods, operator('a', { inventory, cyber }), 0, {
    str: 0,
    dex: 0,
    con: 0,
    int: 0,
    wis: 0,
    cha: 0,
  });
const line = (ls: ReturnType<typeof lines>, id: string) => ls.find((l) => l.id === id);

describe('a Gunlink (CWN 3.6.7.5)', () => {
  const carried = ['rifle', 'hvy-machine-gun', 'knife'].map((id): OperatorItem => ({
    kind: 'weapon',
    id,
    quantity: 1,
  }));
  const linked = (cyber: Parameters<typeof lines>[1]) =>
    lines([...carried, modded('rifle', 's1', [{ id: 'customized' }])], cyber)
      .filter((l) => l.gunlink)
      .map((l) => l.id);

  it('aims an operator’s firearms while it works, and nothing heavy or bladed', () => {
    const gunlink = { id: 'gunlink', complication: null };
    expect(linked([gunlink])).toEqual(['rifle', 'mod:s1']);
    expect(linked([])).toEqual([]);
    const mods = [{ id: 'low-maintenance', days: 99 }];
    expect(linked([{ ...gunlink, mods }])).toEqual([]);
  });

  it('comes with the stat lines that list one', () => {
    const guns = (id: string) =>
      npcCombatant(
        cwn,
        nth(
          cwn.npcs.filter((n) => n.id === id),
          0,
        ),
        0,
        'close',
      ).weapons.map((w) => [w.id, w.gunlink]);
    expect(guns('gang-member')).toEqual([
      ['heavy-pistol', true],
      ['knife', undefined],
    ]);
    expect(guns('breaching-team-member').some(([, link]) => link)).toBe(false);
  });
});

describe('modded weapons in a fight (CWN 3.4.5, 2.8.3)', () => {
  it('give each modded unit a line of its own beside the plain stack', () => {
    const plain = { kind: 'weapon' as const, id: 'rifle', quantity: 2 };
    const ls = lines([
      plain,
      modded('rifle', 's1', [{ id: 'customized' }, { id: 'extended-mag' }]),
    ]);
    const rifle = line(ls, 'rifle');
    expect(line(ls, 'mod:s1')).toMatchObject({
      name: 'Rifle (Customized, Extended Mag)',
      hit: (rifle?.hit as number) + 1,
      magazine: (rifle?.magazine as number) * 2,
      loaded: (rifle?.loaded as number) * 2,
    });
    // Only the modded unit carried: no plain line, and one a week unkept is gone.
    expect(lines([modded('rifle', 's1', [{ id: 'customized' }])]).map((l) => l.id)).toEqual([
      'mod:s1',
      'unarmed-attack',
    ]);
    expect(
      lines([modded('rifle', 's1', [{ id: 'customized', days: WEEK }])]).map((l) => l.id),
    ).toEqual(['unarmed-attack']);
    expect(lines([modded('nope', 's2', [{ id: 'customized' }])]).map((l) => l.id)).toEqual([
      'unarmed-attack',
    ]);
    // A unit whose mods were all stripped is plain again.
    expect(lines([modded('rifle', 's1', [])]).map((l) => l.id)).toEqual([
      'rifle',
      'unarmed-attack',
    ]);
    expect(line(lines([modded('rifle', 's3', [{ id: 'gone' }])]), 'mod:s3')?.name).toBe(
      'Rifle (gone)',
    );
  });

  it('aim every gun better with a Gunlink’s Targeting Processor, not blades', () => {
    const gunlink = { id: 'gunlink', complication: null, mods: [{ id: 'targeting-processor' }] };
    const inv = [
      { kind: 'weapon' as const, id: 'rifle', quantity: 1 },
      { kind: 'weapon' as const, id: 'knife', quantity: 1 },
    ];
    const before = lines(inv);
    const after = operatorWeapons(
      cwn,
      rules.mods,
      operator('a', { inventory: inv, cyber: [gunlink] }),
      0,
      { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
    );
    expect(line(after, 'rifle')?.hit).toBe((line(before, 'rifle')?.hit as number) + 1);
    expect(line(after, 'knife')?.hit).toBe(line(before, 'knife')?.hit);
  });

  it('load Stun Rounds, Heavy Sabot, and Integral Toxins into the line', () => {
    const rifle = line(lines([{ kind: 'weapon', id: 'rifle', quantity: 1 }]), 'rifle');
    const stun = line(lines([modded('rifle', 's1', [{ id: 'stun-rounds' }])]), 'mod:s1');
    expect(stun).toMatchObject({
      damageBonus: (rifle?.damageBonus as number) - 2,
      trauma: null,
      nonLethal: true,
      range: {
        normal: Math.floor((rifle?.range?.normal as number) / 2),
        max: Math.floor((rifle?.range?.max as number) / 2),
      },
    });
    const sabot = line(lines([modded('rifle', 's1', [{ id: 'heavy-sabot' }])]), 'mod:s1');
    expect(sabot?.vsMachines).toBe(true);
    const toxic = line(lines([modded('knife', 's1', [{ id: 'integral-toxins' }])]), 'mod:s1');
    expect(toxic?.toxin).toEqual({ damage: 2, shock: 2 });
    expect(toxic?.magazine).toBeNull();
    // Stun Rounds on a gun with no range listed leaves the range alone.
    const odd: ModRules = { ...rules.mods, weapon: [{ id: 'customized', stun: true }] };
    const blade = operatorWeapons(
      cwn,
      odd,
      operator('a', { inventory: [modded('knife', 's1', [{ id: 'customized' }])] }),
      0,
      { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
    );
    expect(line(blade, 'mod:s1')).toMatchObject({ range: null, nonLethal: false });
  });

  it('lets toxins add Shock alone when damage is already at the cap', () => {
    const odd: ModRules = {
      ...rules.mods,
      weapon: [{ id: 'customized', damage: 3, shock: 4, toxin: 1 }],
    };
    const ls = operatorWeapons(
      cwn,
      odd,
      operator('a', { inventory: [modded('knife', 's1', [{ id: 'customized' }])] }),
      0,
      { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
    );
    expect(line(ls, 'mod:s1')?.toxin).toEqual({ damage: 0, shock: 1 });
    expect(line(ls, 'mod:s1')?.shockBonus).toBe(4);
  });

  it('poisons the living on a hit and a miss, but never drones and machines', () => {
    const a = fighter('a', { band: 'melee' });
    const venom = knife({ toxin: { damage: 2, shock: 2 } });
    const man = foe('t', { band: 'melee', hp: 30, maxHp: 30, meleeAc: 15 });
    const bot = foe('m', { band: 'melee', hp: 30, maxHp: 30, kind: 'machine', meleeAc: 15 });
    const b = battle([a, man, bot]);
    // A d20 of 2 misses: Shock 1 + 2.
    attack(b, scriptedRng([2]), a, venom, man);
    expect(man.hp).toBe(27);
    attack(b, scriptedRng([2]), a, venom, bot);
    expect(bot.hp).toBe(29);
    // A d20 of 19 hits: 1d4 of 1 + 2.
    attack(b, scriptedRng([19, 1, 1]), a, venom, man);
    expect(man.hp).toBe(24);
    attack(b, scriptedRng([19, 1, 1]), a, knife(), man);
    expect(man.hp).toBe(23);
  });

  it('arms the operator combatant with their modded lines', () => {
    const o = operator('a', { inventory: [modded('rifle', 's1', [{ id: 'customized' }])] });
    const c = operatorCombatant(cwn, rules, o, 'close');
    expect(c.weapons.map((w) => w.id)).toContain('mod:s1');
  });
});

describe('modded drones and cyber in the wastes (CWN 3.6.6, 3.8.2, 2.8.3)', () => {
  const hummingbird = { model: 'hummingbird', fittings: [], weapons: [], hp: 5, focusGear: false };

  it('grounds a drone with a mod a week unkept: no scouting, no fighting', () => {
    const grounded = { ...hummingbird, mods: [{ id: 'boosted-engine', days: WEEK }] };
    const w = newWastesWorld(
      tinyCtx,
      [operator('a', { drones: [hummingbird, grounded] })],
      createRng('g'),
    );
    expect(scouts(tinyCtx, w).map((s) => s.drone)).toEqual([0]);
    const pilot = fighter('p');
    const stats = droneStats(cwn, rules.drones, grounded, {
      move: 0,
      ac: 0,
      hpPercent: 0,
      grounded: true,
    });
    const sheet = droneSheet(stats, {
      attackBonus: 0,
      skills: { drive: 1 },
      intDexModifier: 0,
      remoteControl: true,
      cranialJack: false,
    });
    expect(droneCombatant(cwn, { ...sheet, hp: 5 }, [], pilot, 0)).toBeNull();
  });

  it('skips monthly maintenance with Low Maintenance working, once a fault is mended', () => {
    const lowMaintenance = {
      id: 'skinmod',
      complication: null,
      mods: [{ id: 'low-maintenance' }],
    };
    const w = newWastesWorld(
      tinyCtx,
      [operator('a', { cyber: [lowMaintenance], skills: { fix: 0 } })],
      createRng('m'),
    );
    w.day = 31;
    maintainCyber(tinyCtx, w, scriptedRng([]));
    expect(w.cyberCare[careKey('a', 'skinmod')]).toBeUndefined();
    const lapsed = { ...lowMaintenance, mods: [{ id: 'low-maintenance', days: 1 }] };
    nth(w.crew, 0).cyber = [lapsed];
    w.stash.supplies = 13;
    maintainCyber(tinyCtx, w, scriptedRng([]));
    expect(w.cyberCare[careKey('a', 'skinmod')]).toEqual({ due: 61, malfunction: null });
    const broken = { due: 31, malfunction: 'loud' };
    w.cyberCare = { [careKey('a', 'skinmod')]: broken };
    nth(w.crew, 0).cyber = [lowMaintenance];
    maintainCyber(tinyCtx, w, scriptedRng([]));
    expect(w.cyberCare[careKey('a', 'skinmod')]).toEqual({ due: 61, malfunction: null });
    expect(w.log.at(-1)).toMatch(/works again\.$/);
    maintainCyber(tinyCtx, w, scriptedRng([]));
    expect(w.cyberCare).toEqual({});
  });
});
