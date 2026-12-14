import { describe, expect, it } from 'vitest';
import { noteLevelUps, seeLevelUp } from '../../../../src/game/cwn/wastes/level-ups.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { operator, tinyCtx } from './helpers.ts';

// Levels waiting for the level-up dialog (CWN 2.7.1; src/game/cwn/crawl/ladder.ts's award).
describe('levels not yet seen', () => {
  it('keeps what each operator was before the first unseen level, until seen', () => {
    const w = newWastesWorld(tinyCtx, [operator('a'), operator('b')], createRng('lv'));
    const start = w.crew;
    const [a, b] = start as [(typeof start)[number], (typeof start)[number]];
    w.crew = [{ ...a, level: 2, maxHp: a.maxHp + 3 }, b];
    noteLevelUps(w, start);
    expect(w.levelUps).toEqual({ a: { level: 1, maxHp: a.maxHp } });
    const second = w.crew;
    w.crew = [
      { ...(second[0] as typeof a), level: 3, maxHp: a.maxHp + 6 },
      { ...b, level: 2 },
    ];
    // b's record is missing from this list: someone who joined since.
    noteLevelUps(w, [second[0] as typeof a]);
    expect(w.levelUps).toEqual({ a: { level: 1, maxHp: a.maxHp } });
    seeLevelUp(w, 'a');
    seeLevelUp(w, 'nobody');
    expect(w.levelUps).toEqual({});
  });
});
