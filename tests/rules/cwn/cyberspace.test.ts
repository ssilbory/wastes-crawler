import { describe, expect, it } from 'vitest';
import {
  absorb,
  avatarDamage,
  cyberCheck,
  demonStunTarget,
  glitchRounds,
  opposedRoll,
  remotePenalty,
  securityDifficulty,
} from '../../../src/rules/cwn/cyberspace.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';

describe('cyberspace (CWN 4.1.4, 4.2.3, 4.2.5, 4.3.4; Sam’s calls)', () => {
  it('raises security when alerted or for a general Subject', () => {
    expect([securityDifficulty(8, false, false), securityDifficulty(8, true, true)]).toEqual([
      8, 10,
    ]);
  });

  it('checks Int/Program, rolls opposed, and stuns Demons at 8 + skill', () => {
    expect(cyberCheck(scriptedRng([4, 4]), 1, 2, -1, 10)).toEqual({ score: 10, success: true });
    expect(cyberCheck(scriptedRng([1, 1]), 0, null, 0, 7).success).toBe(false);
    expect(opposedRoll(scriptedRng([3, 4]), 2)).toBe(9);
    expect(demonStunTarget(3)).toBe(11);
  });

  it('does 1d10 a level, at least one, through Shielding first', () => {
    expect(avatarDamage(scriptedRng([7]), 0)).toBe(7);
    expect(avatarDamage(scriptedRng([7, 3]), 2)).toBe(10);
    expect(absorb(5, 8)).toEqual({ shield: 0, hp: 3 });
    expect(absorb(10, 4)).toEqual({ shield: 6, hp: 0 });
  });

  it('runs Glitch for 2 + Program rounds, and charges -2 a level from a remote link', () => {
    expect([glitchRounds(null), glitchRounds(3)]).toEqual([2, 5]);
    expect([remotePenalty(0), remotePenalty(-2)]).toEqual([-0, -4]);
  });
});
