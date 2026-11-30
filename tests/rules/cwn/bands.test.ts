import { describe, expect, it } from 'vitest';
import { distance, inMeleeModifier, rangeModifier, step } from '../../../src/rules/cwn/bands.ts';
import { cwnBreaks, cwnMoraleRoll } from '../../../src/rules/cwn/core.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';

describe('range bands', () => {
  it('takes the farther band, so only two in melee are in melee', () => {
    expect(distance('melee', 'melee')).toBe('melee');
    expect(distance('melee', 'close')).toBe('close');
    expect(distance('far', 'close')).toBe('far');
  });

  it('moves one band at a time, no further than melee or far', () => {
    expect(step('close', true)).toBe('melee');
    expect(step('close', false)).toBe('far');
    expect(step('melee', true)).toBe('melee');
    expect(step('far', false)).toBe('far');
  });

  it('reads range: -2 past normal, none past long (CWN 2.4.5.2)', () => {
    expect(rangeModifier({ normal: 10, max: 80 }, 'close')).toEqual({ ok: true, modifier: 0 });
    expect(rangeModifier({ normal: 10, max: 80 }, 'far')).toEqual({ ok: true, modifier: -2 });
    expect(rangeModifier({ normal: 10, max: 30 }, 'far')).toEqual({ ok: false });
  });

  it('penalizes guns in melee, and stops two-handed ones', () => {
    expect(inMeleeModifier(false)).toEqual({ ok: true, modifier: -4 });
    expect(inMeleeModifier(true)).toEqual({ ok: false });
  });
});

describe('group Morale (CWN 5.2.1)', () => {
  it('rolls 2d6 once, read against each score', () => {
    expect(cwnMoraleRoll(scriptedRng([3, 4]))).toBe(7);
    expect(cwnBreaks(7, 7)).toBe(true);
    expect(cwnBreaks(7, 8)).toBe(false);
    expect(cwnBreaks(7, 8, 1)).toBe(true);
  });
});
