import { describe, expect, it } from 'vitest';
import type { Operator } from '../../../../src/data/schemas/cwn/index.ts';
import { refreshAccess } from '../../../../src/game/cwn/wastes/access.ts';
import {
  buyProgram,
  dropProgram,
  programs,
  writeProgram,
  writeRoom,
} from '../../../../src/game/cwn/wastes/codesmith.ts';
import { stockHere } from '../../../../src/game/cwn/wastes/market.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { operator } from './helpers.ts';
import { townCtx } from './town.ts';

const coder = (patch: Partial<Operator> = {}) =>
  operator('c', {
    skills: { program: 2 },
    inventory: [{ kind: 'deck', id: 'scrap-deck', quantity: 1 }],
    deck: 'scrap-deck',
    ...patch,
  });
const inTown = (ops = [coder()]) => {
  const w = newWastesWorld(townCtx, ops, createRng('c'));
  w.position = { col: 3, row: 1 };
  w.stash.scrap = 10000;
  return w;
};
const c = (w: ReturnType<typeof inTown>) => nth(w.crew, 0);

describe('codesmiths and programs (CWN 4.3.1, 4.3.2)', () => {
  it('lists every Verb and Subject', () => {
    expect(programs(townCtx)).toHaveLength(36);
  });

  it('sells programs at the markup, once each, where there’s a codesmith', () => {
    const w = inTown();
    expect(buyProgram(townCtx, w, 'c', 'stun', 'credits')).toBe('credits are no good out here');
    expect(buyProgram(townCtx, w, 'c', 'nope', 'scrap')).toBe('no such program or operator');
    expect(buyProgram(townCtx, w, 'c', 'stun', 'scrap')).toBeNull();
    expect(c(w).programs).toEqual([{ id: 'stun', kind: 'verb', from: 'bought' }]);
    expect(w.stash.scrap).toBe(10000 - 150);
    expect(buyProgram(townCtx, w, 'c', 'stun', 'scrap')).toBe('c already has Stun');
    expect(buyProgram(townCtx, w, 'c', 'camera', 'scrap')).toBeNull();
    expect(c(w).programs.at(-1)).toEqual({ id: 'camera', kind: 'subject', from: 'bought' });
    w.position = { col: 2, row: 1 };
    expect(buyProgram(townCtx, w, 'c', 'door', 'scrap')).toBe('there’s no codesmith here');
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(buyProgram(townCtx, w, 'c', 'door', 'scrap')).toBe('deal with the encounter first');
  });

  it('writes programs with Program-1+, a week less a day a level, as many as can be kept up', () => {
    const w = inTown([coder(), operator('n', { skills: {} })]);
    expect(writeProgram(townCtx, w, createRng('x'), 'n', 'stun')).toBe(
      'writing programs takes Program-1',
    );
    expect(writeProgram(townCtx, w, createRng('x'), 'c', 'nope')).toBe(
      'no such program or operator',
    );
    expect(writeProgram(townCtx, w, createRng('x'), 'c', 'stun')).toBeNull();
    expect([w.day, c(w).programs]).toEqual([6, [{ id: 'stun', kind: 'verb', from: 'written' }]]);
    expect(w.log.at(-1)).toBe('Day 6. c finishes Stun.');
    expect(writeProgram(townCtx, w, createRng('x'), 'c', 'stun')).toBe('c already has Stun');
    for (const id of ['blind', 'camera', 'door']) writeProgram(townCtx, w, createRng('x'), 'c', id);
    expect(writeRoom(c(w))).toBe(4);
    expect(writeRoom(operator('x', { skills: {} }))).toBe(0);
    expect(writeProgram(townCtx, w, createRng('x'), 'c', 'turret')).toBe(
      'c can keep up only 4 written programs',
    );
    expect(writeRoom({ ...c(w), foci: [{ id: 'expert-programmer', level: 1 }] })).toBe(4 + 1 + 2);
    w.over = true;
    expect(writeProgram(townCtx, w, createRng('x'), 'c', 'turret')).toBe('the game is over');
  });

  it('drops programs, unloading them', () => {
    const w = inTown([
      coder({ programs: [{ id: 'stun', kind: 'verb', from: 'bought' }], loaded: ['stun'] }),
      operator('o'),
    ]);
    expect(dropProgram(w, 'c', 'kill')).toBe('they don’t have that program');
    expect(dropProgram(w, 'c', 'stun')).toBeNull();
    expect([c(w).programs, c(w).loaded]).toEqual([[], []]);
  });

  it('refreshes each hacker’s Access every morning', () => {
    const w = inTown([coder(), operator('o')]);
    expect(w.access).toEqual({ c: 3, o: 0 });
    w.access = { c: 0, o: 0 };
    refreshAccess(townCtx, w);
    expect(w.access).toEqual({ c: 3, o: 0 });
  });

  it('shelves decks the post can get', () => {
    const w = inTown();
    expect(
      stockHere(townCtx, w)
        .filter((g) => g.kind === 'deck')
        .map((g) => g.id),
    ).toEqual(['scrap-deck']);
  });
});
