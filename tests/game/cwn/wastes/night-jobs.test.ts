import { describe, expect, it } from 'vitest';
import type { Operator } from '../../../../src/data/schemas/cwn/index.ts';
import { nightJobs } from '../../../../src/game/cwn/wastes/night-jobs.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { operator, tinyCtx } from './helpers.ts';

// Sam's calls (docs/rules-adaptation.md, Chrome Wastes: Camp): checks against 8 on the tiny map.
const medkit = { kind: 'gear' as const, id: 'kit-medkit', quantity: 1 };
const op = (id: string, patch: Partial<Operator> = {}) => operator(id, { foci: [], ...patch });
const world = (crew: Operator[]) => newWastesWorld(tinyCtx, crew, createRng('n'));
const hp = (w: ReturnType<typeof world>, id: string) => w.crew.find((o) => o.id === id)?.hp;

describe('working on the rig (Int/Fix)', () => {
  it('doubles the night’s repair and field-fixes on any success', () => {
    const w = world([op('f', { skills: { fix: 1 } }), op('g', { skills: { fix: 1 } })]);
    const work = nightJobs(tinyCtx, w, scriptedRng([4, 3, 1, 1]), { f: 'rig', g: 'rig' });
    expect(work).toEqual({ rigWork: { times: 2, fieldFix: true }, encounter: null });
    expect(w.log.slice(-2)).toEqual([
      'f works on the rig (8 vs 8): the repairs go twice as far.',
      'g works on the rig (3 vs 8): no headway.',
    ]);
  });

  it('does nothing extra on a failure', () => {
    const w = world([op('f', { skills: { fix: 1 } })]);
    expect(nightJobs(tinyCtx, w, scriptedRng([1, 1]), { f: 'rig' }).rigWork).toBeUndefined();
  });
});

describe('scavenging nearby (Wis/Survive)', () => {
  const crew = () => [op('s', { skills: { survive: 1 } }), op('t', { skills: { survive: 1 } })];

  it('finds scrap, and fuel for the tank on 12 or more', () => {
    const w = world(crew());
    w.rig.fuel = 10;
    const plan = { s: 'scavenge', t: 'scavenge' } as const;
    expect(nightJobs(tinyCtx, w, scriptedRng([6, 5, 3, 4, 3, 2]), plan).encounter).toBeNull();
    expect([w.stash.scrap, w.rig.fuel]).toEqual([5, 10.5]);
    expect(w.log.slice(-2)).toEqual([
      's scavenges (12 vs 8): 3 scrap and 0.5 fuel.',
      't scavenges (8 vs 8): 2 scrap.',
    ]);
  });

  it('finds no fuel with the tank and jerrycans full', () => {
    const w = world(crew());
    nightJobs(tinyCtx, w, scriptedRng([6, 6, 1]), { s: 'scavenge' });
    expect(w.log.at(-1)).toBe('s scavenges (13 vs 8): 1 scrap.');
  });

  it('draws one encounter when it fails by 3 or more', () => {
    const w = world(crew());
    w.position = { col: 2, row: 0 };
    const work = nightJobs(tinyCtx, w, scriptedRng([1, 1, 360, 1, 1]), {
      s: 'scavenge',
      t: 'scavenge',
    });
    expect(work.encounter).toBe(1);
    expect(w.log.slice(-2)).toEqual([
      's scavenges (3 vs 8) and draws attention.',
      't scavenges (3 vs 8): nothing worth taking.',
    ]);
  });

  it('draws nothing at a gate, however badly it fails', () => {
    const w = world(crew());
    w.position = { col: 1, row: 1 };
    expect(nightJobs(tinyCtx, w, scriptedRng([1, 1]), { s: 'scavenge' }).encounter).toBeNull();
    expect(w.log.at(-1)).toBe('s scavenges (3 vs 8): nothing worth taking.');
  });

  it('comes back empty when it fails by less', () => {
    const w = world(crew());
    expect(nightJobs(tinyCtx, w, scriptedRng([3, 3]), { s: 'scavenge' }).encounter).toBeNull();
    expect(w.log.at(-1)).toBe('s scavenges (7 vs 8): nothing worth taking.');
  });
});

describe('patching up the crew (Int or Dex/Heal, CWN 2.5.4)', () => {
  const medic = (kit = true) => op('m', { skills: { heal: 1 }, inventory: kit ? [medkit] : [] });

  it('needs a medkit', () => {
    const w = world([medic(false), op('a', { hp: 1 })]);
    nightJobs(tinyCtx, w, scriptedRng([]), { m: 'patch' });
    expect(w.log.at(-1)).toBe('m has no medkit to patch anyone up with.');
  });

  it('needs someone hurt with room for the Strain', () => {
    const w = world([medic(), op('a', { hp: 1 })]);
    w.strain.a = 99;
    nightJobs(tinyCtx, w, scriptedRng([]), { m: 'patch' });
    expect(hp(w, 'a')).toBe(1);
  });

  it('gives first aid to the most hurt, at a point of System Strain', () => {
    const w = world([medic(), op('b', { hp: 5 }), op('a', { hp: 3 }), op('c', { hp: 5 })]);
    nightJobs(tinyCtx, w, scriptedRng([4, 3, 4]), { m: 'patch' });
    expect([hp(w, 'a'), w.strain.a]).toEqual([6, 1]);
    expect(w.log.at(-1)).toBe('m patches up a (8 vs 8): 3 HP.');
  });

  it('heals 1d6-1 from a medic without Heal', () => {
    const w = world([op('m', { skills: {}, inventory: [medkit] }), op('a', { hp: 1 })]);
    nightJobs(tinyCtx, w, scriptedRng([6, 3, 3]), { m: 'patch' });
    expect(hp(w, 'a')).toBe(3);
  });

  it('does little on a failed check', () => {
    const w = world([medic(), op('a', { hp: 3 })]);
    nightJobs(tinyCtx, w, scriptedRng([1, 1]), { m: 'patch' });
    expect(hp(w, 'a')).toBe(3);
    expect(w.log.at(-1)).toBe("m can't do much for a (3 vs 8).");
  });
});
