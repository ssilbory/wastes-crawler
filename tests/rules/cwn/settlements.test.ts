import { describe, expect, it } from 'vitest';
import { markedUp, recoveryDays, sellPrice } from '../../../src/rules/cwn/settlements.ts';

describe('settlement prices and recovery (Sam’s calls; CWN 3.6.1)', () => {
  it('marks SRD prices up out in the wastes, rounding up', () => {
    expect(markedUp(200, 0)).toBe(200);
    expect(markedUp(200, 25)).toBe(250);
    expect(markedUp(25, 50)).toBe(38);
  });

  it('pays a share of list for what the crew sells, rounding down', () => {
    expect(sellPrice(250, 50)).toBe(125);
    expect(sellPrice(25, 50)).toBe(12);
  });

  it('turns recovery times into days', () => {
    expect(recoveryDays({ amount: 1, unit: 'hour' })).toBe(0);
    expect(recoveryDays({ amount: 4, unit: 'day' })).toBe(4);
    expect(recoveryDays({ amount: 2, unit: 'week' })).toBe(14);
    expect(recoveryDays({ amount: 1, unit: 'month' })).toBe(30);
  });
});
