import { describe, expect, it } from 'vitest';
import { loadText, overText, readiedBar, stowedBar } from '../../src/render/load-view.ts';
import type { Load } from '../../src/rules/encumbrance.ts';

const load = (l: Partial<Load> = {}): Load => ({
  readied: 3,
  stowed: 8,
  readiedLimit: 5,
  stowedLimit: 10,
  excess: 0,
  state: 'ok',
  ...l,
});

describe('a load in words', () => {
  it('reads out the load against its limits', () => {
    expect(loadText(load())).toBe('Readied 3/5, Stowed 8/10');
    expect(loadText(load({ excess: 2, state: 'overloaded' }))).toBe(
      'Readied 3/5, Stowed 8/10. Overloaded by 2',
    );
    expect(loadText(load({ excess: 9, state: 'too-heavy' }))).toBe(
      'Readied 3/5, Stowed 8/10. Too heavy to move by 9',
    );
    expect(overText(load())).toBeNull();
  });
});

describe('the load bars', () => {
  it('shows used and free under the limit, with what is worn as a part of its own', () => {
    expect(readiedBar(load(), 2)).toEqual({
      text: '3 of 5, 2 free',
      over: null,
      note: 'Includes 2 worn',
      own: 20,
      other: 40,
      limit: null,
    });
    expect(readiedBar(load({ readied: 0 }), 0)).toMatchObject({
      text: '0 of 5, 5 free',
      note: null,
      own: 0,
      other: 0,
    });
  });

  it('is full at the limit, and not over it', () => {
    expect(stowedBar(load({ stowed: 10 }), 2.5)).toEqual({
      text: '10 of 10, 0 free',
      over: null,
      note: 'Includes 2.5 of the party stash',
      own: 75,
      other: 25,
      limit: null,
    });
  });

  it('runs past the limit, says by how much, and shows where the limit falls', () => {
    const over = load({ readied: 7, stowed: 20, excess: 12, state: 'too-heavy' });
    expect(readiedBar(over, 0)).toMatchObject({
      text: '7 of 5',
      over: 'Too heavy to move by 2',
      own: 100,
      limit: (5 / 7) * 100,
    });
    expect(stowedBar(over, 5)).toMatchObject({
      text: '20 of 10',
      over: 'Too heavy to move by 10',
      own: 75,
      other: 25,
      limit: 50,
    });
    // Only the limit that is passed says so.
    expect(stowedBar(load({ readied: 6, excess: 1, state: 'overloaded' }), 0).over).toBeNull();
  });

  it('stays within the bar when the limit is nothing', () => {
    expect(readiedBar(load({ readied: 0, readiedLimit: 0 }), 0)).toMatchObject({
      own: 0,
      other: 0,
      limit: null,
    });
  });
});
