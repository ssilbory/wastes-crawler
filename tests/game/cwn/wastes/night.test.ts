import { describe, expect, it } from 'vitest';
import type { Operator, WastesContent } from '../../../../src/data/schemas/cwn/index.ts';
import { spendNight } from '../../../../src/game/cwn/wastes/night.ts';
import { camp } from '../../../../src/game/cwn/wastes/travel.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng, type Rng } from '../../../../src/rules/rng.ts';
import { scriptedThen } from '../../../helpers/scripted-rng.ts';
import { nth } from '../combat/helpers.ts';
import { operator, tiny, tinyCtx } from './helpers.ts';

// Sam's calls (docs/rules-adaptation.md, Chrome Wastes: Camp).
const op = (id: string, patch: Partial<Operator> = {}) => operator(id, { foci: [], ...patch });
/** On open ground (1 in 2 a night): 1 meets the table, then 1 thugs or 2 the roach. */
const world = (crew: Operator[] = [op('a', { hp: 3 })], c = tinyCtx) => {
  const w = newWastesWorld(c, crew, createRng('night'));
  w.position = { col: 2, row: 0 };
  return w;
};
const then = (faces: number[]): Rng => scriptedThen(faces, createRng('rest'));
const hp = (w: ReturnType<typeof world>, id = 'a') => w.crew.find((o) => o.id === id)?.hp;

describe('a night without a plan', () => {
  it('rests everyone and draws nothing for foes or jobs', () => {
    const w = world();
    w.strain.a = 2;
    expect(spendNight(tinyCtx, w, then([]), null)).toBeNull();
    expect([w.day, hp(w), w.strain.a, w.encounter]).toEqual([2, 4, 1, null]);
    expect(w.log.at(-1)).toBe('Day 2. The crew wakes in the rig.');
  });

  it('can’t be spent with something in the way', () => {
    const w = world();
    w.over = true;
    expect(spendNight(tinyCtx, w, then([]), null)).toBe('the game is over');
  });

  it('brings no rest while squatting, or with the rig wrecked, downtime days included', () => {
    const w = world();
    w.living = { ...w.living, squatting: true };
    w.strain.a = 2;
    camp(tinyCtx, w, then([]));
    expect([hp(w), w.strain.a]).toEqual([3, 2]);
    expect(w.log.at(-1)).toBe('Day 2. The crew wakes in the rig, unrested: the crew is squatting.');
    const v = world([op('a', { hp: 3, skills: { fix: 1 } })]);
    v.rig.hp = 0;
    // Judged as the night begins: fixing the rig tonight doesn't save tonight's rest.
    spendNight(tinyCtx, v, then([2, 4, 3]), { a: 'rig' });
    expect([v.rig.hp, hp(v)]).toEqual([1, 3]);
    expect(v.log.at(-1)).toBe('Day 2. The crew wakes in the rig, unrested: the rig is wrecked.');
  });

  it('ends quietly if the night takes the last of the crew', () => {
    const w = world();
    w.infected = ['a'];
    w.strain = { a: 99 };
    expect(spendNight(tinyCtx, w, then([2]), { a: 'sleep' })).toBeNull();
    expect([w.over, w.encounter]).toEqual([true, null]);
  });
});

describe('foes at the camp in the night (CWN 2.3.4, 2.4.2.2)', () => {
  it('hit a camp with no watch unseen: no jobs, no rest', () => {
    const w = world([op('a', { hp: 3 }), op('f', { skills: { fix: 1 } })]);
    w.rig.hp = 20;
    expect(spendNight(tinyCtx, w, then([1, 1]), { a: 'sleep', f: 'rig' })).toBeNull();
    expect(w.encounter).toEqual({
      entry: 0,
      count: 2,
      hostile: true,
      scouted: false,
      caught: false,
      ambush: 'surprised',
    });
    expect([hp(w), w.rig.hp]).toEqual([3, 20]);
    expect(w.log.slice(-2)).toEqual([
      'Day 2. Foes come in the night, and no one rests.',
      '2 × Unaffiliated Street Thug hit the camp in the night.',
    ]);
    expect(w.foes['npc:unaffiliated-street-thug']?.met).toBe(1);
  });

  it('are spotted when a watcher’s Notice meets their Sneak, PCs winning ties', () => {
    const w = world();
    spendNight(tinyCtx, w, then([1, 1, 3, 3, 3, 3]), { a: 'watch' });
    expect(w.encounter?.ambush).toBe('spotted');
    expect(w.log.at(-1)).toBe(
      'The crew spots 2 × Unaffiliated Street Thug creeping up on the camp.',
    );
    const v = world([op('a'), op('b')]);
    spendNight(tinyCtx, v, then([1, 1, 6, 6, 1, 1, 1, 1]), { a: 'watch', b: 'watch' });
    expect(v.encounter?.ambush).toBe('surprised');
  });

  it('need a watcher to beat 8 against machines', () => {
    const w = world();
    spendNight(tinyCtx, w, then([1, 2, 4, 3, 2]), { a: 'watch' });
    expect(w.encounter).toMatchObject({ entry: 1, count: 2, ambush: 'spotted' });
    const v = world();
    spendNight(tinyCtx, v, then([1, 2, 4, 2, 1]), { a: 'watch' });
    expect(v.encounter?.ambush).toBe('surprised');
  });

  it('never catch a crew with someone Alert unaware', () => {
    const w = world([operator('a')]);
    w.position = { col: 2, row: 0 };
    spendNight(tinyCtx, w, then([1, 1]), { a: 'sleep' });
    expect(w.encounter?.ambush).toBe('spotted');
    const v = world([operator('a', { hp: 0 }), op('b')]);
    spendNight(tinyCtx, v, then([1, 1]), { a: 'sleep', b: 'sleep' });
    expect(v.encounter?.ambush).toBe('surprised');
  });

  it('don’t come at a gate, or when the night is quiet', () => {
    const w = world();
    w.position = { col: 1, row: 1 };
    spendNight(tinyCtx, w, then([]), { a: 'watch' });
    expect([w.encounter, hp(w)]).toEqual([null, 4]);
    const v = world();
    spendNight(tinyCtx, v, then([2]), { a: 'watch' });
    expect(v.encounter).toBeNull();
  });

  it('don’t come when they’re mindless', () => {
    const zombies: WastesContent = {
      ...tiny,
      maps: [
        {
          ...nth(tiny.maps, 0),
          encounters: [
            { ...nth(nth(tiny.maps, 0).encounters, 0), kind: 'creature', id: 'cannibal-zombie' },
          ],
        },
      ],
    };
    const zctx: WastesContext = { ...tinyCtx, content: zombies };
    const w = world(undefined, zctx);
    spendNight(zctx, w, then([1, 1]), { a: 'sleep' });
    expect([w.encounter, hp(w)]).toEqual([null, 4]);
  });
});

describe('a scavenge gone wrong', () => {
  it('draws a normal encounter in the morning, and the crew still rests', () => {
    const w = world([op('a', { hp: 3, skills: { survive: 0 } })]);
    w.position = { col: 2, row: 0 };
    spendNight(tinyCtx, w, scriptedThen([2, 1, 1, 1, 6, 6], createRng('rest')), { a: 'scavenge' });
    expect(hp(w)).toBe(4);
    expect(w.encounter).toEqual({
      entry: 0,
      count: 2,
      hostile: false,
      scouted: false,
      caught: false,
    });
    expect(w.log.slice(-2)).toEqual([
      'Day 2. The crew wakes in the rig.',
      '2 × Unaffiliated Street Thug watch the rig pass (friendly).',
    ]);
  });
});
