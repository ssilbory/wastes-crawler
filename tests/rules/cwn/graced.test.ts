import { describe, expect, it } from 'vitest';
import {
  artPointsEarned,
  cyberArtPenalty,
  HAND_OF_DOOM,
  instinctRolls,
  levelThird,
  skinOfSteel,
} from '../../../src/rules/cwn/graced.ts';
import { loadCwnSrd } from '../../../src/data/cwn.ts';

// vendor/cwn-srd/ 6.3.1, 6.3.1.1, 6.3.2.
const table = loadCwnSrd()['art-points'];

describe('the Graced numbers', () => {
  it('earn art points by level, from the table', () => {
    expect(artPointsEarned(table, 1)).toBe(2);
    expect(artPointsEarned(table, 4)).toBe(6);
    expect(artPointsEarned(table, 10)).toBe(11);
  });

  it('lose a cyber system’s Strain in points, at least one each (6.3.2)', () => {
    expect(cyberArtPenalty([])).toBe(0);
    expect(cyberArtPenalty([0, 0.25, 2])).toBe(4);
  });

  it('scale Blades of Will, Hand of Doom, and Skin of Steel with level', () => {
    expect([1, 3, 8].map(levelThird)).toEqual([0, 1, 2]);
    expect(skinOfSteel(1)).toEqual({ ac: 16, traumaTarget: 1 });
    expect(skinOfSteel(5)).toEqual({ ac: 18, traumaTarget: 2 });
    expect(HAND_OF_DOOM.trauma.rating).toBe(3);
  });

  it('give Martial Instinct the highest combat skill in rolls, at least one', () => {
    expect(instinctRolls({})).toBe(1);
    expect(instinctRolls({ shoot: 2, stab: 1, heal: 4 })).toBe(2);
  });
});
