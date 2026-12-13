import { describe, expect, it } from 'vitest';
import { threatLines } from '../../src/render/wastes-threat.ts';

describe('wastes threat', () => {
  it('words each way of fighting, as the fantasy words its trial fights', () => {
    expect(
      threatLines([
        { way: 'foot', winRate: 0.824, downRate: 0.45 },
        { way: 'rig', winRate: 1, downRate: 0 },
      ]),
    ).toEqual([
      'On foot: the crew wins 82% of trial fights, and someone goes down in 45%.',
      'From the rig: the crew wins 100% of trial fights, and someone goes down in 0%.',
    ]);
    expect(threatLines([{ way: 'only', winRate: 0.5, downRate: 0.7 }])).toEqual([
      'The crew wins 50% of trial fights, and someone goes down in 70%.',
    ]);
    expect(threatLines([])).toEqual([]);
  });
});
