import { describe, expect, it } from 'vitest';
import {
  baseAccess,
  linkPenalty,
  writeCapacity,
  writeDays,
} from '../../../src/rules/cwn/hacking.ts';

describe('hacking (CWN 4.1.2, 4.1.3, 4.3.2)', () => {
  it('adds Int, Program, and the deck’s Bonus Access, never below 0', () => {
    expect(baseAccess(1, 2, 1)).toBe(4);
    expect(baseAccess(0, null, 1)).toBe(1);
    expect(baseAccess(-2, null, 1)).toBe(0);
  });

  it('takes -1 through a VR crown and -2 wireless', () => {
    expect(linkPenalty('cranial-jack', false)).toBe(0);
    expect(linkPenalty('vr-crown', false)).toBe(-1);
    expect(linkPenalty('vr-crown', true)).toBe(-3);
    expect(linkPenalty('cranial-jack', true)).toBe(-2);
  });

  it('writes in a week less a day a level, keeping up two a level and Expert Programmer’s more', () => {
    expect([writeDays(1), writeDays(4)]).toEqual([6, 3]);
    expect(writeCapacity(null, null)).toBe(0);
    expect(writeCapacity(2, null)).toBe(4);
    expect(writeCapacity(1, 3)).toBe(7);
  });
});
