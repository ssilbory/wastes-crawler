import { describe, expect, it } from 'vitest';
import { cwnSaveFails } from '../../../src/rules/cwn/core.ts';
import { halfUp, inNormalRange, suppressing } from '../../../src/rules/cwn/fire.ts';

describe('covering fire and pins', () => {
  it('takes something to brace on, or a fixed mount for the heavy guns', () => {
    expect(suppressing({ suppress: true, category: 'firearm' })).toEqual({ suppress: 'braced' });
    expect(suppressing({ suppress: true, category: 'heavy' })).toEqual({ suppress: 'fixed' });
    expect(suppressing({ suppress: true, category: 'vehicle' })).toEqual({ suppress: 'fixed' });
    expect(suppressing({ suppress: false, category: 'firearm' })).toEqual({});
  });

  it('halves damage, rounding up', () => {
    expect([7, 8, 1, 0, -2].map(halfUp)).toEqual([4, 4, 1, 0, 0]);
  });

  it('reaches as far as the normal range', () => {
    const range = { normal: 10 };
    expect([inNormalRange(range, 'close'), inNormalRange(range, 'far')]).toEqual([true, false]);
    expect(inNormalRange(null, 'melee')).toBe(false);
  });

  it('knows how likely a save is to fail: a 1 always does, and a 20 never', () => {
    expect([1, 2, 15, 20, 25].map(cwnSaveFails)).toEqual([0.05, 0.05, 0.7, 0.95, 0.95]);
  });
});
