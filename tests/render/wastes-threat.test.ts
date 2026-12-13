import { describe, expect, it } from 'vitest';
import type { Trial } from '../../src/game/cwn/wastes/threat.ts';
import { dangerWord, threatLines } from '../../src/render/wastes-threat.ts';
import { content } from '../game/cwn/wastes/helpers.ts';

const { dangers } = content.threat;
const odds = (winRate: number, downRate: number): Trial => ({ way: 'only', winRate, downRate });

describe('wastes threat', () => {
  it('words each way of fighting with its danger, as the fantasy words its trial fights', () => {
    expect(
      threatLines(dangers, [
        { way: 'foot', winRate: 0.824, downRate: 0.45 },
        { way: 'rig', winRate: 1, downRate: 0 },
      ]),
    ).toEqual([
      'On foot, risky: the crew wins 82% of trial fights, and someone goes down in 45%.',
      'From the rig, looks easy: the crew wins 100% of trial fights, and someone goes down in 0%.',
    ]);
    expect(threatLines(dangers, [odds(0.5, 0.7)])).toEqual([
      'Looks hard: the crew wins 50% of trial fights, and someone goes down in 70%.',
    ]);
    expect(threatLines(dangers, [odds(0.1, 1)])[0]).toMatch(/^Deadly: the crew wins 10%/);
    expect(threatLines(dangers, [])).toEqual([]);
  });

  it('names a danger at each boundary of the odds (Sam’s call, Threat readout)', () => {
    const word = (win: number, down: number) => dangerWord(dangers, odds(win, down));
    expect(word(0.9, 0.24)).toBe('looks easy');
    expect(word(0.9, 0.25)).toBe('risky');
    expect(word(0.89, 0)).toBe('risky');
    expect(word(0.6, 1)).toBe('risky');
    expect(word(0.59, 0)).toBe('looks hard');
    expect(word(0.3, 1)).toBe('looks hard');
    expect(word(0.29, 0)).toBe('deadly');
    expect(word(0, 1)).toBe('deadly');
  });
});
