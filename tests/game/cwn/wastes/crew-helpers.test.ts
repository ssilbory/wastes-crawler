import { describe, expect, it } from 'vitest';
import {
  newWastesWorld,
  replaceOperator,
  withDice,
} from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { operator, tinyCtx } from './helpers.ts';

const fresh = () => newWastesWorld(tinyCtx, [operator('a'), operator('b')], createRng('crew'));

describe('the crew in the world', () => {
  it('replaces one operator by id, with a new one or a change, and leaves the rest', () => {
    const w = fresh();
    const b = w.crew[1];
    replaceOperator(w, 'a', { ...operator('a'), hp: 1 });
    expect(w.crew.map((o) => o.hp)[0]).toBe(1);
    replaceOperator(w, 'a', (o) => ({ ...o, hp: o.hp + 2 }));
    expect([w.crew[0]?.hp, w.crew[1]]).toEqual([3, b]);
    replaceOperator(w, 'nobody', (o) => ({ ...o, hp: 0 }));
    expect(w.crew.map((o) => o.id)).toEqual(['a', 'b']);
  });

  it('runs an action on the world’s own dice and keeps where they left off', () => {
    const w = fresh();
    const before = [...w.rng];
    const first = withDice(w, (_w, rng) => rng.int(1, 1000));
    expect(w.rng).not.toEqual(before);
    const again = { ...w, rng: before as typeof w.rng };
    expect(withDice(again, (_w, rng) => rng.int(1, 1000))).toBe(first);
    const given = scriptedRng([7]);
    expect(withDice(w, (_w, rng) => rng.int(1, 10), { ...given, state: () => [1, 2, 3, 4] })).toBe(
      7,
    );
    expect(w.rng).toEqual([1, 2, 3, 4]);
  });
});
