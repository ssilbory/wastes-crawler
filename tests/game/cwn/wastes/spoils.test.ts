import { describe, expect, it } from 'vitest';
import type { WastesEncounter, WastesRoadLine } from '../../../../src/data/schemas/cwn/index.ts';
import { startBattle } from '../../../../src/game/cwn/combat/round.ts';
import { releaseSpirits } from '../../../../src/game/cwn/combat/spirits.ts';
import type { Battle } from '../../../../src/game/cwn/combat/types.ts';
import { beginCrawlFight, endCrawlFight } from '../../../../src/game/cwn/crawl/fight.ts';
import { enterSite } from '../../../../src/game/cwn/crawl/walk.ts';
import { groupFoes } from '../../../../src/game/cwn/wastes/groups.ts';
import { beatenKinds } from '../../../../src/game/cwn/wastes/spoils.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { atSite, crawlCtx } from '../crawl/helpers.ts';
import { tinyCtx } from './helpers.ts';

// Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Encounters, Foe casters.
const loot = { bullets: { count: 1, sides: 1, modifier: 0 }, scrap: null, fuel: null };
const SUMMONER: WastesEncounter = {
  kind: 'creature',
  id: 'spirit-caller',
  count: 1,
  weight: 1,
  ...loot,
};
const GANG: WastesEncounter = { ...SUMMONER, kind: 'npc', id: 'gang-member', count: 2 };

/** The crew kills every foe, whose spirits fade with them. */
function killAll(b: Battle): void {
  const foes = b.combatants.filter((c) => c.side === 'enemy');
  for (const c of foes) if (!c.spirit) Object.assign(c, { status: 'dead', hp: 0 });
  releaseSpirits(b);
  expect(foes.filter((c) => c.spirit).map((c) => c.status)).toContain('destroyed');
  b.winner = 'party';
}

describe('spirits who fade with their summoner', () => {
  it.each([
    ['leads', SUMMONER, GANG, [1, 2]],
    ['follows', GANG, SUMMONER, [2, 1]],
  ])('leave no loot when the summoner %s', (_, own, other, shares) => {
    const line: WastesRoadLine = { ...own, followers: [other] };
    const n = { count: Number(own.count), followers: [Number(other.count)] };
    const b = startBattle(createRng('spoils'), groupFoes(tinyCtx, line, n, 'close'));
    killAll(b);
    expect(beatenKinds(b, line, line.followers).map((g) => g.beaten)).toEqual(shares);
  });

  it.each([
    ['a site’s foe', SUMMONER, [], 1],
    ['a boss’s other guard', GANG, [{ foes: SUMMONER, count: 1 }], 3],
  ])('leave no loot when the summoner is %s', (_, foes, also, bullets) => {
    const w = atSite();
    enterSite(crawlCtx, w);
    const count = Number(foes.count);
    const fight = { key: null, sentry: null, rung: null, foes, count, also };
    Object.assign(w.crawl as object, { fight });
    const before = w.stash.bullets;
    const b = beginCrawlFight(crawlCtx, w, createRng('f'));
    killAll(b);
    endCrawlFight(crawlCtx, w, b, createRng('l'));
    expect(w.stash.bullets).toBe(before + bullets);
  });
});
