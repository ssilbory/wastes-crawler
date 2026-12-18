import { describe, expect, it } from 'vitest';
import { payroll } from '../../../src/rules/cwn/guards.ts';

const hired = (...wages: number[]) => wages.map((wage, i) => ({ id: i + 1, wage }));
const split = (dollars: number, ...wages: number[]) => {
  const { stay, leave } = payroll(hired(...wages), dollars);
  return [stay.map((g) => g.id), leave.map((g) => g.id)];
};

describe('who the day’s wages keep', () => {
  it('is everyone, if the money runs to it', () => {
    expect(split(150, 50, 100)).toEqual([[1, 2], []]);
    expect(split(0)).toEqual([[], []]);
  });

  it('loses the dearest first, even where dropping someone cheaper would do', () => {
    expect(split(600, 50, 500, 100)).toEqual([[1, 3], [2]]);
    expect(split(149, 50, 500, 100)).toEqual([[1], [2, 3]]);
    expect(split(49, 50, 500, 100)).toEqual([[], [2, 3, 1]]);
  });

  it('loses the last hired of two at one wage', () => {
    expect(split(60, 50, 50)).toEqual([[1], [2]]);
  });
});
