import { describe, expect, it } from 'vitest';
import { cwnLevelSummary, pendingLines } from '../../src/render/cwn-level-view.ts';
import { ctx, operator } from '../game/cwn/wastes/helpers.ts';

// What a Chrome level brought (CWN 2.7.1), for the level-up dialog.
const a = operator('a');
const summary = (o: typeof a, before: { level: number; maxHp: number } | null) =>
  cwnLevelSummary(ctx.data, ctx.rules, o, before);

describe('the Chrome level-up summary', () => {
  it('sets the level against the operator before it: hit points, attack bonus, saves, picks', () => {
    const two = { ...a, level: 2, maxHp: 10, skillPoints: 3, pendingFoci: 1 };
    expect(summary(two, { level: 1, maxHp: 6 })).toEqual([
      'a reaches level 2.',
      'Hit points 6 → 10 (+4).',
      'Attack bonus +1 → +2.',
      'Saves: Physical 14+ → 13+, Evasion 15+ → 14+, Mental 15+ → 14+, Luck 15+ → 14+.',
      '3 skill points to spend.',
      '1 Focus pick to take.',
    ]);
  });

  it('leaves out an attack bonus and saves that stayed put', () => {
    const plain = { ...a, edges: ['hard-to-kill'], level: 3, maxHp: 12 };
    expect(summary(plain, { level: 3, maxHp: 8 })).toEqual([
      'a reaches level 3.',
      'Hit points 8 → 12 (+4).',
      'Nothing left to spend.',
    ]);
    expect(summary({ ...plain, level: 3 }, { level: 2, maxHp: 8 })[2]).toMatch(/^Saves:/);
  });

  it('gives the numbers as they stand when the levels were already seen', () => {
    expect(summary(a, null)).toEqual([
      'a, level 1: 6 hit points, attack bonus +1.',
      'Saves: Physical 14+, Evasion 15+, Mental 15+, Luck 15+.',
      'Nothing left to spend.',
    ]);
  });

  it('counts the points and picks left', () => {
    expect(pendingLines({ ...a, skillPoints: 1, pendingFoci: 2, pendingEdges: 1 })).toEqual([
      '1 skill point to spend.',
      '2 Focus picks to take.',
      '1 Edge pick to take.',
    ]);
  });
});
