import { describe, expect, it } from 'vitest';
import { loadCrawl, loadCwnSrd, loadLadder, SHIPPED_LADDER } from '../../../../src/data/cwn.ts';
import { ladderProblems } from '../../../../src/data/ladder-check.ts';
import { LadderContentSchema, type LadderContent } from '../../../../src/data/schemas/cwn/index.ts';
import { nextRung, rungOf, won } from '../../../../src/game/cwn/crawl/ladder.ts';
import { ladderOf } from '../../../../src/game/cwn/wastes/setting.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { content, ctx, operator } from './helpers.ts';

const game = (setting: 'wastes' | 'magic') =>
  newWastesWorld(ctx, [operator('a')], createRng('setting'), true, setting);

describe('each world’s ladder', () => {
  it('parses to exactly what ships', () => {
    expect(LadderContentSchema.parse(SHIPPED_LADDER)).toStrictEqual(SHIPPED_LADDER);
  });

  it('goes by the map, not by magic being on', () => {
    expect(nextRung(ctx, game('wastes'))?.id).toBe('razor');
    const w = game('magic');
    expect(nextRung(ctx, w)?.id).toBe('vr-drone');
    expect(rungOf(ctx, 'dragon').site).toBe('dragon-roost');
    expect(ladderOf(ctx, w).ending.title).toBe('The dragon falls');
    w.ladder.beaten = ctx.ladder.rungs.map((r) => r.id);
    expect(won(ctx, w)).toBe(false);
    w.ladder.beaten = ctx.ladder.magic.rungs.map((r) => r.id);
    expect(won(ctx, w)).toBe(true);
  });
});

describe('ladder content across the worlds', () => {
  const problems = (ladder: LadderContent) =>
    ladderProblems(loadCwnSrd(), content, loadCrawl(), ladder);

  it('flags a rung in the wrong world and an id used twice', () => {
    const ladder = loadLadder();
    const razor = nth(ladder.rungs, 0);
    const { magic } = ladder;
    expect(
      problems({ ...ladder, magic: { ...magic, rungs: [...magic.rungs, { ...razor }] } }),
    ).toEqual([
      'rungs/razor: the id is taken',
      'rungs/razor: site chop-shop is in the other world',
    ]);
    const roaming = { ...razor, id: 'wyrm', site: 'dragon-roost' };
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
