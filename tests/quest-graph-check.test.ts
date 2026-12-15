import { describe, expect, it } from 'vitest';
import { linkErrors, needsItself } from '../src/data/quest-graph-check.ts';

const quest = (needs: string[] = [], giver = 'ann', payer?: string) => ({
  giver,
  ...(payer === undefined ? {} : { payer }),
  prerequisites: { quests: needs, minLevel: 1 },
});
const givers = new Set(['ann', 'bob']);

describe('quest links', () => {
  const quests = new Map([['first', quest()]]);
  const errors = (q: ReturnType<typeof quest>) => linkErrors('jobs/odd', q, givers, quests);

  it('passes real givers, payers, and prerequisites', () => {
    expect(errors(quest())).toEqual([]);
    expect(errors(quest(['first'], 'ann', 'bob'))).toEqual([]);
  });

  it('names each unknown link, in order', () => {
    expect(errors(quest(['ghost', 'first', 'wraith'], 'cat', 'dan'))).toEqual([
      'jobs/odd: unknown giver cat',
      'jobs/odd: unknown payer dan',
      'jobs/odd: unknown prerequisite ghost',
      'jobs/odd: unknown prerequisite wraith',
    ]);
  });

  it('refuses a payer who is the giver', () => {
    expect(errors(quest([], 'ann', 'ann'))).toEqual(['jobs/odd: the giver already pays']);
  });
});

describe('quest loops', () => {
  const quests = new Map([
    ['self', quest(['self'])],
    ['a', quest(['b'])],
    ['b', quest(['c'])],
    ['c', quest(['a'])],
    ['outside', quest(['a'])],
    ['root', quest()],
    ['left', quest(['root'])],
    ['right', quest(['root'])],
    ['top', quest(['left', 'right', 'ghost'])],
  ]);

  it('finds a quest that needs itself, directly or through others', () => {
    expect(['self', 'a', 'b', 'c'].filter((id) => needsItself(id, quests))).toEqual([
      'self',
      'a',
      'b',
      'c',
    ]);
  });

  it('clears shared and unknown prerequisites, and a quest that only leads to a loop', () => {
    expect(['top', 'root', 'outside'].filter((id) => needsItself(id, quests))).toEqual([]);
  });
});
