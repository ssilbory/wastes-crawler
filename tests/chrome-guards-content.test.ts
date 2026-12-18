import { describe, expect, it } from 'vitest';
import { loadCwnSrd, loadWastes } from '../src/data/cwn.ts';
import { guardProblems } from '../src/data/guards-check.ts';
import { PassengerSchema } from '../src/data/schemas/cwn/index.ts';

const cwn = loadCwnSrd();
const w = loadWastes();
const [muscle] = w.guards;
if (!muscle) throw new Error('no guards');

describe('the shipped guards', () => {
  it('hold together: three kinds, dearer the deeper they are sold', () => {
    expect(guardProblems(cwn, w)).toEqual([]);
    expect(w.guards.map((g) => [g.id, g.wage, g.minDepth])).toEqual([
      ['street-muscle', 50, 0],
      ['corp-guard', 100, 1],
      ['elite-bodyguard', 500, 2],
    ]);
  });
});

describe('the guards check', () => {
  it('flags ids and names used twice, and stat lines no one could hire', () => {
    const guards = [
      muscle,
      { ...muscle, npc: 'nobody' },
      { ...muscle, id: 'bare', npc: 'unarmed' },
    ];
    const npc = cwn.npcs.find((n) => n.id === muscle.npc);
    if (!npc) throw new Error('no stat line');
    const data = { ...cwn, npcs: [...cwn.npcs, { ...npc, id: 'unarmed', weapons: [] }] };
    expect(guardProblems(data, { ...w, guards, guardNames: ['A', 'B', 'A'] })).toEqual([
      'guards/street-muscle: the id is taken',
      'guards/street-muscle: unknown npc nobody',
      'guards/bare: unarmed has no weapons',
      'guardNames: a name is listed twice',
    ]);
  });

  it('flags a map with no one to hire', () => {
    const guards = w.guards.filter((g) => g.minDepth > 0);
    expect(guardProblems(cwn, { ...w, guards })).toEqual([
      'city-edge: no guards for hire',
      'blight-edge: no guards for hire',
    ]);
  });
});

describe('a guard in the save', () => {
  const guard = {
    id: 'guard-1',
    kind: 'guard',
    type: 'street-muscle',
    name: 'Ash Vega',
    npc: muscle.npc,
    hp: 5,
    wage: 50,
    strain: 0,
    post: 'rig',
  };
  it('has a job, a wage, a post, and Strain where the others have a source', () => {
    expect(PassengerSchema.parse(guard)).toEqual(guard);
    expect(PassengerSchema.safeParse({ ...guard, source: 'x' }).success).toBe(false);
    expect(PassengerSchema.safeParse({ ...guard, kind: 'captive' }).success).toBe(false);
    const { id, name, npc, hp } = guard;
    const old = { id, name, npc, hp, kind: 'escort', source: 'escort-midwife' };
    expect(PassengerSchema.parse(old)).toEqual(old);
  });
});
