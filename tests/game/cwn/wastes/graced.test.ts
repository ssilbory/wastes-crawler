import { describe, expect, it } from 'vitest';
import { darkenArts, learnArt } from '../../../../src/game/cwn/wastes/graced.ts';
import { camp } from '../../../../src/game/cwn/wastes/travel.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { graced } from '../mage-fixture.ts';
import { operator, tinyCtx } from './helpers.ts';

// vendor/cwn-srd/ 6.3.1, 6.3.2, 6.3.1.1 Refulgent Vitality; Sam's calls, Chrome Wastes Graced.
const fresh = (arts: string[] = [], patch = {}) =>
  newWastesWorld(
    tinyCtx,
    [graced(arts, { id: 'g', name: 'Gil', level: 3, ...patch }), operator('a')],
    createRng('w'),
    true,
  );

describe('a Graced at the rig', () => {
  it('masters new arts with free points, working at once', () => {
    const w = fresh([], { level: 1 });
    expect(learnArt(tinyCtx, w, 'x', 'spiritbane')).toBe('no such operator');
    expect(learnArt(tinyCtx, w, 'g', 'nonesuch')).toBe("that art can't be bought");
    expect(learnArt(tinyCtx, w, 'g', 'alacrity-improved')).toBe(
      'that costs 3 art points; Gil has 2',
    );
    expect(learnArt(tinyCtx, w, 'g', 'arcane-skill', 'notice')).toBeNull();
    expect(nth(w.crew, 0)).toMatchObject({ arts: ['arcane-skill'], artSkill: 'notice' });
    expect(w.log.at(-1)).toBe('Gil masters Arcane Skill.');
  });

  it('lets arts go dark and lights them again as the points allow', () => {
    const w = fresh(['brazen-thews', 'faultless-grace'], {
      level: 1,
      cyber: [{ id: 'cranial-jack', complication: null }],
    });
    expect(darkenArts(tinyCtx, w, 'x', [])).toBe('no such operator');
    expect(darkenArts(tinyCtx, w, 'g', [])).toBe('those arts need 2 art points; Gil has 1');
    expect(darkenArts(tinyCtx, w, 'g', ['brazen-thews'])).toBeNull();
    expect(w.log.at(-1)).toBe('Gil lets 1 of their arts go dark.');
    const lit = fresh(['brazen-thews']);
    expect(darkenArts(tinyCtx, lit, 'g', [])).toBeNull();
    expect(lit.log.at(-1)).toBe("Gil's arts are all lit.");
  });

  it('heals twice the level a night with Refulgent Vitality', () => {
    const w = fresh(['refulgent-vitality'], { hp: 1, maxHp: 30 });
    w.crew = w.crew.map((o) => (o.id === 'a' ? { ...o, hp: 1, maxHp: 30 } : o));
    camp(tinyCtx, w, createRng('c'));
    expect(w.crew.map((o) => o.hp)).toEqual([7, 2]);
  });
});
