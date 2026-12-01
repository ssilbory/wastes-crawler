import { describe, expect, it } from 'vitest';
import { workLock } from '../../../../src/game/cwn/crawl/act.ts';
import { harm } from '../../../../src/game/cwn/crawl/hazards.ts';
import { enterSite, stepCrew } from '../../../../src/game/cwn/crawl/walk.ts';
import { operatorSheet } from '../../../../src/game/cwn/sheet.ts';
import type { Rng } from '../../../../src/rules/rng.ts';
import { scriptedThen } from '../../../helpers/scripted-rng.ts';
import { nth } from '../combat/helpers.ts';
import { graced } from '../mage-fixture.ts';
import { operator } from '../wastes/helpers.ts';
import { atSite, crawlCtx, lead } from './helpers.ts';

// vendor/cwn-srd/ 6.3.1.1 Refulgent Vitality and Arcane Skill, 2.5.1 stabilizing.
const high: Rng = { next: () => 0.999, int: (_min, max) => max, state: () => [1, 2, 3, 4] };
const s = (faces: number[]) => scriptedThen(faces, high);
const gil = (arts: string[], patch = {}) =>
  graced(arts, { id: 'g', name: 'Gil', inventory: [], magic: false, ...patch });

describe('the Graced in a crawl site', () => {
  it('Refulgent Vitality stabilizes them at once, Frail', () => {
    const w = atSite([lead(), gil(['refulgent-vitality'])]);
    harm(crawlCtx, w, s([]), 'g', 99);
    expect(nth(w.crew, 1).hp).toBe(1);
    expect(w.frail).toEqual([{ id: 'g', tried: false }]);
    expect(w.log.at(-1)).toBe('Gil goes down, and their flesh knits. Gil is Frail.');
    harm(crawlCtx, w, s([]), 'g', 99);
    expect(w.crew.map((o) => o.id)).toEqual(['a']);
  });

  it('Arcane Skill in Heal: +1, and no medkit needed', () => {
    const medic = gil(['arcane-skill'], { artSkill: 'heal', skills: { heal: 0 } });
    const m = operatorSheet(crawlCtx.data, crawlCtx.rules, medic).modifiers;
    const need = 8 - Math.max(m.int, m.dex) - 1;
    const w = atSite([lead({ skills: {} }), medic, operator('b', { skills: {} })]);
    harm(crawlCtx, w, s([need - 1, 1]), 'b', 99);
    expect(w.log.at(-1)).toBe('b goes down, and Gil stabilizes them. b is Frail.');
  });

  it('Arcane Skill in Fix picks locks without tools', () => {
    const w = atSite([gil(['arcane-skill'], { artSkill: 'fix', skills: { fix: 0 } })]);
    enterSite(crawlCtx, w);
    stepCrew(crawlCtx, w, s([]), 'forward');
    stepCrew(crawlCtx, w, s([]), 'forward');
    expect(workLock(crawlCtx, w, s([6, 6]), 'pick')).toBeNull();
    expect(w.log.at(-1)).toBe('Gil works at the door, and it opens.');
  });
});
