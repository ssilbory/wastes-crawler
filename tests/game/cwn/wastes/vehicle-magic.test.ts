import { describe, expect, it } from 'vitest';
import type { WastesContent, WastesEncounter } from '../../../../src/data/schemas/cwn/index.ts';
import { settle } from '../../../../src/game/cwn/combat/ai.ts';
import { escape } from '../../../../src/game/cwn/combat/driving.ts';
import type { Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { beginFight, endFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { castMendMachine } from '../../../../src/game/cwn/wastes/magic.ts';
import { ritualSummon } from '../../../../src/game/cwn/wastes/spirits.ts';
import { run } from '../../../../src/game/cwn/wastes/road.ts';
import {
  newWastesWorld,
  rigStats,
  type WastesContext,
} from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { nth } from '../combat/helpers.ts';
import { mage, summoner } from '../mage-fixture.ts';
import { operator, tiny, tinyCtx } from './helpers.ts';

// Sam's house vehicle magic (8g; docs/rules-adaptation.md, Chrome Wastes vehicle magic).
const caller: WastesEncounter = {
  kind: 'creature',
  id: 'wheel-caller',
  count: 2,
  ride: { model: 'car', fittings: [], weapons: [], crew: 1 },
  weight: 1,
  bullets: null,
  scrap: null,
  fuel: null,
};
const map = nth(tiny.maps, 0);
const content: WastesContent = {
  ...tiny,
  maps: [{ ...map, encounters: [caller] }, nth(tiny.maps, 1)],
};
const ctx: WastesContext = { ...tinyCtx, content };

describe('Mend Machine between fights', () => {
  it('a day’s Effort mends the rig a d6 a spell level', () => {
    const m = mage({ id: 'm', name: 'Mox', level: 3, prepared: ['mend-machine'] });
    const w = newWastesWorld(tinyCtx, [m, operator('a')], createRng('w'), true);
    const max = rigStats(tinyCtx, w).hp;
    expect(castMendMachine(tinyCtx, w, scriptedRng([]), 'x', max)).toBe('no such operator');
    expect(castMendMachine(tinyCtx, w, scriptedRng([]), 'a', max)).toBe(
      "a hasn't prepared Mend Machine",
    );
    expect(castMendMachine(tinyCtx, w, scriptedRng([]), 'm', max)).toBe('the rig is whole');
    w.rig.hp = max - 20;
    w.effort = { m: 5 };
    expect(castMendMachine(tinyCtx, w, scriptedRng([6, 6, 6]), 'm', max)).toBeNull();
    expect(w.rig.hp).toBe(max - 2);
    expect(w.log.at(-1)).toBe('Mox mends the rig for 18.');
    castMendMachine(tinyCtx, w, scriptedRng([6, 6, 6]), 'm', max);
    expect(w.rig.hp).toBe(max);
    w.rig.hp = 1;
    w.effort = { m: 0 };
    expect(castMendMachine(tinyCtx, w, scriptedRng([]), 'm', max)).toBe(
      'Mox has no Effort left today',
    );
  });
});

describe('road casters and machine spirits', () => {
  it('foe casters ride, their spirits with them; a chase reads the creature’s skill', () => {
    const w = newWastesWorld(
      ctx,
      [operator('a'), operator('b', { skills: { drive: 2 } })],
      createRng('w'),
      true,
    );
    w.encounter = { entry: 0, count: 2, hostile: true, scouted: false, caught: false };
    const b = beginFight(ctx, w, createRng('f'));
    const foes = b.combatants.filter((c) => c.side === 'enemy');
    expect(foes.map((c) => [c.id, c.aboard])).toEqual([
      ['ride-0', null],
      ['wheel-caller-0', 'ride-0'],
      ['wheel-caller-0-spirit-0', null],
      ['wheel-caller-0-spirit-1', 'ride-0'],
      ['ride-1', null],
      ['wheel-caller-1', 'ride-1'],
      ['wheel-caller-1-spirit-0', null],
      ['wheel-caller-1-spirit-1', 'ride-1'],
    ]);
    expect(run(ctx, w, scriptedRng([6, 6, 1, 1, 1, 1]))).toBeNull();
    expect(w.encounter).toBeNull();
  });

  it('the crew’s machine spirit rides in the rig', () => {
    const gremlin = {
      id: 'gremlin',
      name: 'Gremlin',
      form: 'spirit-form-i',
      powers: ['ghost-in-the-machine'],
    };
    const sid = summoner({ id: 's', name: 'Sid', level: 3, designs: [gremlin] });
    const w = newWastesWorld(
      ctx,
      [sid, operator('b', { skills: { drive: 2 } })],
      createRng('w'),
      true,
    );
    w.summonEffort = { s: 5 };
    expect(ritualSummon(ctx, w, 's', 'gremlin')).toBeNull();
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    const b = beginFight(ctx, w, createRng('f'));
    expect(b.combatants.find((c) => c.id === 'spirit-1')?.aboard).toBe('rig');
    // It gets away in the rig with its summoner, and is still with the crew.
    escape(b, b.combatants.find((c) => c.id === 'rig') as Combatant);
    settle(b, createRng('m'));
    expect(b.winner).toBe('enemy');
    endFight(ctx, w, b, createRng('g'));
    expect(w.spirits.map((s) => s.id)).toEqual(['spirit-1']);
  });
});
