import { describe, expect, it } from 'vitest';
import type { Trial } from '../../src/game/cwn/wastes/threat.ts';
import { currentThreat, dangerWord, threatLines } from '../../src/render/wastes-threat.ts';
import { content } from '../game/cwn/wastes/helpers.ts';

const { dangers } = content.threat;
const odds = (winRate: number, downRate: number): Trial => ({
  way: 'only',
  winRate,
  downRate,
  foughtOn: false,
});

describe('wastes threat', () => {
  it('words each way of fighting with its danger, as the fantasy words its trial fights', () => {
    expect(
      threatLines(dangers, [
        { way: 'foot', winRate: 0.824, downRate: 0.45, foughtOn: false },
        { way: 'rig', winRate: 1, downRate: 0, foughtOn: false },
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

  it('says when the trials fought on where the player may drive away', () => {
    expect(threatLines(dangers, [{ ...odds(0.7, 0.2), foughtOn: true }])).toEqual([
      'Risky: the crew wins 70% of trial fights, and someone goes down in 20%, fighting on rather than driving away once their vehicles are wrecked.',
    ]);
  });

  it('shows lines only while they were weighed for the current key', () => {
    const shown = { key: 'a', lines: ['Risky: …'] };
    expect(currentThreat(shown, 'a')).toEqual(['Risky: …']);
    expect(currentThreat(shown, 'b')).toBeNull();
    expect(currentThreat(shown, null)).toBeNull();
    expect(currentThreat(null, 'a')).toBeNull();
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
