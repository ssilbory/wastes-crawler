import { describe, expect, it } from 'vitest';
import type { WastesEncounter } from '../../../../src/data/schemas/cwn/index.ts';
import { treatInfection } from '../../../../src/game/cwn/wastes/clinic.ts';
import { creatureProblems, foeKnown } from '../../../../src/data/cwn-check.ts';
import { foeName, meet, rollEncounter } from '../../../../src/game/cwn/wastes/meetings.ts';
import { beginFight, endFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import {
  catchInfections,
  cureInfection,
  passSteps,
  worsen,
} from '../../../../src/game/cwn/wastes/infection.ts';
import { castHealInjury, strainRoom } from '../../../../src/game/cwn/wastes/magic.ts';
import { drink, stow } from '../../../../src/game/cwn/wastes/magic-items.ts';
import { camp } from '../../../../src/game/cwn/wastes/travel.ts';
import { footFuelMost } from '../../../../src/game/cwn/wastes/fuel.ts';
import { leaveRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng, scriptedThen } from '../../../helpers/scripted-rng.ts';
import { battle, fighter, nth } from '../combat/helpers.ts';
import { high } from '../combat/spell-helpers.ts';
import { mage } from '../mage-fixture.ts';
import { operator, tiny, tinyCtx } from './helpers.ts';
import { townCtx } from './town.ts';

// Sam's calls, Chrome Wastes foes (8f2).
const s = (faces: number[]) => scriptedThen(faces, high);
const line = (id: string): WastesEncounter => ({
  kind: 'creature',
  id,
  count: 2,
  weight: 1,
  bullets: null,
  scrap: null,
  fuel: null,
});
const zctx: WastesContext = {
  ...tinyCtx,
  content: {
    ...tiny,
    maps: tiny.maps.map((m, i) =>
      i === 0 ? { ...m, encounters: [line('cannibal-zombie'), line('orc-raider')] } : m,
    ),
  },
};
const fresh = (ctx: WastesContext = zctx) =>
  newWastesWorld(ctx, [operator('a'), operator('b')], createRng('z'), true);

describe('creatures on the road', () => {
  it('are named, and the mindless never parley', () => {
    expect(foeName(zctx, line('dragon'))).toBe('Dragon');
    const w = fresh();
    meet(zctx, w, 0, false, scriptedRng([]));
    expect(w.encounter).toMatchObject({ count: 2, hostile: true });
    meet(zctx, w, 1, false, scriptedRng([6, 6]));
    expect(w.encounter?.hostile).toBe(false);
  });

  it('fight as creatures, and the bitten save after', () => {
    const w = fresh();
    meet(zctx, w, 0, false, scriptedRng([]));
    const b = beginFight(zctx, w, createRng('f'));
    expect(b.combatants.filter((c) => c.side === 'enemy').map((c) => c.name)).toEqual([
      'Cannibal Zombie 1',
      'Cannibal Zombie 2',
    ]);
    for (const c of b.combatants.filter((x) => x.side === 'enemy')) c.status = 'dead';
    b.winner = 'party';
    b.bitten = ['a', 'b'];
    endFight(zctx, w, b, s([1, 20]));
    expect(w.infected).toEqual(['a']);
    expect(w.log).toContain('a is Infected.');
    expect(w.log).toContain('b fights off the infection.');
  });

  it('pass over the dead, the unknown, and the already infected', () => {
    const w = fresh();
    w.infected = ['a'];
    const b = battle([fighter('a'), fighter('b', { status: 'dead' })]);
    b.bitten = ['a', 'b', 'x'];
    catchInfections(w, b, s([]));
    expect(w.infected).toEqual(['a']);
    catchInfections(w, battle([]), s([]));
  });
});

describe('an infection', () => {
  it('lays 2 Strain a shift, eases none overnight, and turns them past the maximum', () => {
    const w = fresh();
    w.infected = ['a'];
    passSteps(zctx, w, 1);
    expect(w.strain).toEqual({});
    passSteps(zctx, w, 1);
    expect(w.strain).toEqual({ a: 2 });
    worsen(zctx, w, 2, 2);
    expect(w.strain).toEqual({ a: 2 });
    w.strain = { ...w.strain, b: 1 };
    camp(zctx, w, createRng('c'));
    // The rest of the day's three shifts, and no easing.
    expect(w.strain).toEqual({ a: 8 });
    const room = strainRoom(zctx, w, nth(w.crew, 0));
    w.strain = { a: 8 + room - 1 };
    w.frail = [
      { id: 'a', tried: false },
      { id: 'b', tried: false },
    ];
    passSteps(zctx, w, 2);
    expect(w.crew.map((o) => o.id)).toEqual(['b']);
    expect(w.infected).toEqual([]);
    expect(w.log.at(-1)).toBe('a succumbs to the infection and turns.');
  });

  it('leaves a party on foot the fuel it can still carry when one of it turns', () => {
    const w = newWastesWorld(
      zctx,
      ['a', 'b', 'c'].map((id) => operator(id)),
      createRng('z'),
      true,
    );
    w.rig.spare = 30;
    expect(leaveRig(zctx, w, { stay: ['c'], fuel: footFuelMost(zctx, w, ['c']) })).toBeNull();
    w.infected = ['a'];
    w.strain = { a: 99 };
    worsen(zctx, w, 0, 8);
    expect([w.crew.map((o) => o.id), w.away?.fuel]).toEqual([['b', 'c'], footFuelMost(zctx, w)]);
    expect(w.log.at(-1)).toMatch(/^The party can carry only [\d.]+ fuel now/);
  });

  it('can lose the whole crew, on the road or overnight', () => {
    const w = newWastesWorld(zctx, [operator('a')], createRng('z'), true);
    w.infected = ['a'];
    w.strain = { a: 99 };
    camp(zctx, w, createRng('c'));
    expect(w.over).toBe(true);
    expect(w.log.at(-1)).toBe('The crew is lost in the wastes.');
  });

  it('is cured by Heal Injury, an elixir, or a street doc', () => {
    const w = newWastesWorld(
      zctx,
      [mage({ id: 'm', name: 'Mox' }), operator('a')],
      createRng('z'),
      true,
    );
    w.infected = ['a', 'm'];
    w.crew = w.crew.map((o) => (o.id === 'a' ? { ...o, hp: o.maxHp } : o));
    w.crew = w.crew.map((o) => (o.id === 'm' ? { ...o, prepared: ['heal-injury'] } : o));
    expect(castHealInjury(zctx, w, s([]), 'm', 'a')).toBeNull();
    expect(w.infected).toEqual(['m']);
    expect(w.log).toContain('Heal Injury burns the infection out of a.');
    const e = stow(zctx, w, 'clearing-draught', true);
    drink(zctx, w, s([]), e.uid, 'm');
    expect(w.infected).toEqual([]);
    expect(cureInfection(w, 'm', 'x')).toBe(false);
    expect(cureInfection({ ...w, infected: ['ghost'] }, 'ghost', 'x')).toBe(true);

    const t = newWastesWorld(townCtx, [operator('a')], createRng('t'), true);
    t.position = { col: 3, row: 1 };
    t.stash.scrap = 100000;
    expect(treatInfection(townCtx, t, 'a', 'scrap')).toBe('they aren’t Infected');
    t.infected = ['a'];
    expect(treatInfection(townCtx, t, 'a', 'credits')).not.toBeNull();
    expect(treatInfection(townCtx, t, 'a', 'scrap')).toBeNull();
    expect(t.log.at(-1)).toBe('Doc burns the infection out of a.');
    t.position = { col: 1, row: 1 };
    expect(treatInfection(townCtx, t, 'a', 'scrap')).toBe('there’s no street doc here');
    t.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(treatInfection(townCtx, t, 'a', 'scrap')).not.toBeNull();
  });
});

describe('the creatures shipped', () => {
  it('carry real gear, and a Wpn line carries some', () => {
    const c = nth(tinyCtx.content.creatures, 0);
    const broken = {
      ...tinyCtx.content,
      creatures: [
        { ...c, id: 'x', weapons: ['laser'], armor: 'tin', line: { ...c.line, damage: null } },
        { ...c, id: 'y', weapons: [], line: { ...c.line, damage: null } },
        {
          ...c,
          id: 'z',
          weapons: ['knife'],
          line: { ...c.line, damage: { count: 1, sides: 4, modifier: 0 } },
        },
      ],
    };
    expect(creatureProblems(tinyCtx.data, broken)).toEqual([
      'creatures/x: unknown weapon laser',
      'creatures/x: unknown armor tin',
      'creatures/y: a Wpn line needs weapons',
      'creatures/z: a natural attack carries no weapons',
    ]);
    expect(foeKnown(tinyCtx.data, broken, { kind: 'creature', id: 'nope' })).toBe(false);
    const magical = {
      ...tinyCtx.content,
      creatures: [
        {
          ...c,
          id: 'w',
          mage: { cast: 1, effort: 1, spells: ['zap'] },
          summoner: {
            summon: 1,
            effort: 1,
            spirits: [{ id: 's', name: 'S', form: 'blob', powers: ['zap'] }],
          },
          arts: ['juggling'],
        },
      ],
    };
    expect(creatureProblems(tinyCtx.data, magical)).toEqual([
      'creatures/w: unknown spell zap',
      'creatures/w: unknown spirit form blob',
      'creatures/w: unknown spirit power zap',
      'creatures/w: unknown art juggling',
    ]);
  });
});

describe('mage foes in the wastes', () => {
  it('are met only in games with magic on', () => {
    const magicLine = { ...line('petty-mage'), magic: true, weight: 100 };
    const ctx: WastesContext = {
      ...tinyCtx,
      content: {
        ...tiny,
        maps: tiny.maps.map((m, i) =>
          i === 0 ? { ...m, encounters: [line('orc-raider'), magicLine] } : m,
        ),
      },
    };
    const off = newWastesWorld(ctx, [operator('a')], createRng('z'), false);
    const on = newWastesWorld(ctx, [operator('a')], createRng('z'), true);
    expect(rollEncounter(ctx, off, { col: 2, row: 1 }, scriptedRng([1, 1]))).toBe(0);
    expect(rollEncounter(ctx, on, { col: 2, row: 1 }, scriptedRng([1, 50]))).toBe(1);
  });
});

describe('the magical world', () => {
  it('starts at its own start, or the wastes’ if it has none', () => {
    const ctx: WastesContext = {
      ...tinyCtx,
      content: { ...tiny, magicStart: { map: 'other', col: 1, row: 0 } },
    };
    const w = newWastesWorld(ctx, [operator('a')], createRng('m'), true, 'magic');
    expect([w.map, w.position]).toEqual(['other', { col: 1, row: 0 }]);
    const none = newWastesWorld(
      { ...tinyCtx, content: { ...tiny, magicStart: undefined } },
      [operator('a')],
      createRng('m'),
      true,
      'magic',
    );
    expect(none.map).toBe(tiny.start.map);
  });
});
