import { describe, expect, it } from 'vitest';
import { loadCrawl, loadCwnSrd, loadLadder, SHIPPED_LADDER } from '../../../../src/data/cwn.ts';
import { ladderProblems } from '../../../../src/data/ladder-check.ts';
import {
  LadderContentSchema,
  type Ladder,
  type LadderContent,
} from '../../../../src/data/schemas/cwn/index.ts';
import { nextRung, rungOf, won } from '../../../../src/game/cwn/crawl/ladder.ts';
import { ladderOf } from '../../../../src/game/cwn/wastes/setting.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { content, ctx, operator } from './helpers.ts';

const game = (setting: 'wastes' | 'magic', c: WastesContext = ctx) =>
  newWastesWorld(c, [operator('a')], createRng('setting'), true, setting);

const roost: Ladder = {
  rungs: [{ ...nth(ctx.ladder.rungs, 0), id: 'wyrm', site: 'dragon-roost' }],
  ending: { title: 'The wyrm falls', text: ['Quiet.'] },
};
const withMagic: WastesContext = { ...ctx, ladder: { ...ctx.ladder, magic: roost } };

describe('each world’s ladder', () => {
  it('parses to exactly what ships', () => {
    expect(LadderContentSchema.parse(SHIPPED_LADDER)).toStrictEqual(SHIPPED_LADDER);
  });

  it('is never won where there is no ladder to climb', () => {
    const w = game('magic');
    expect(ladderOf(ctx, w)).toBeNull();
    expect(nextRung(ctx, w)).toBeNull();
    expect(won(ctx, w)).toBe(false);
  });

  it('goes by the map, not by magic being on', () => {
    expect(nextRung(withMagic, game('wastes'))?.id).toBe('razor');
    const w = game('magic', withMagic);
    expect(nextRung(withMagic, w)?.id).toBe('wyrm');
    expect(rungOf(withMagic, 'wyrm').site).toBe('dragon-roost');
    w.ladder.beaten = ['wyrm'];
    expect(won(withMagic, w)).toBe(true);
  });
});

describe('ladder content across the worlds', () => {
  const problems = (ladder: LadderContent) =>
    ladderProblems(loadCwnSrd(), content, loadCrawl(), ladder);

  it('flags a rung in the wrong world and an id used twice', () => {
    const ladder = loadLadder();
    const razor = nth(ladder.rungs, 0);
    expect(problems({ ...ladder, magic: { ...roost, rungs: [{ ...razor }] } })).toEqual([
      'rungs/razor: the id is taken',
      'rungs/razor: site chop-shop is in the other world',
    ]);
    const roaming = { ...nth(roost.rungs, 0), site: 'dragon-roost' };
    expect(problems({ ...ladder, rungs: [...ladder.rungs, roaming] })).toEqual([
      'rungs/wyrm: site dragon-roost must hold the boss once',
      'rungs/wyrm: site dragon-roost is in the other world',
    ]);
  });

  it('checks a hidden site against its own world’s rungs', () => {
    const hidden = {
      ...content,
      maps: content.maps.map((m) =>
        m.id === 'dragon-wastes'
          ? { ...m, sites: m.sites.map((s) => ({ ...s, hiddenUntil: 'razor' })) }
          : m,
      ),
    };
    expect(ladderProblems(loadCwnSrd(), hidden, loadCrawl(), loadLadder())).toEqual([
      'dragon-wastes: Last Light waits on unknown rung razor',
      'dragon-wastes: The Roost waits on unknown rung razor',
      'dragon-wastes: Troll Bridge waits on unknown rung razor',
    ]);
  });
});
