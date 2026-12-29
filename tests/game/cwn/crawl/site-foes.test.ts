import { describe, expect, it } from 'vitest';
import type { CrawlLine, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { beginCrawlFight, endCrawlFight } from '../../../../src/game/cwn/crawl/fight.ts';
import { wanderCheck } from '../../../../src/game/cwn/crawl/hazards.ts';
import { here } from '../../../../src/game/cwn/crawl/levels.ts';
import { bunkAt } from '../../../../src/game/cwn/crawl/raid.ts';
import { foesFight } from '../../../../src/game/cwn/crawl/site-foes.ts';
import { enterSite, stepCrew } from '../../../../src/game/cwn/crawl/walk.ts';
import { raiseAlert } from '../../../../src/game/cwn/net/defenders.ts';
import { readWastesSlot, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import type { WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { crawlTarget } from '../../../../src/render/crawl-notes.ts';
import { crawlPortrait } from '../../../../src/render/encounter-portrait.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { nth } from '../combat/helpers.ts';
import { hacker, inside, netCtx, s } from '../net/helpers.ts';
import { ctx as shipped, operator } from '../wastes/helpers.ts';
import { atSite, crawlCtx, lead, testSite } from './helpers.ts';
import { crawlOf, featuresOf, raiding } from './raid-helpers.ts';

// Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Mixed groups, Crawl fights.
/** Dice that come to this many on a face of 1. */
const flat = (n: number) => ({ count: 1, sides: 2, modifier: n - 1 });
const GANG: CrawlLine = {
  kind: 'npc',
  id: 'gang-lieutenant-or-minor-boss',
  count: 1,
  weight: 3,
  bullets: flat(5),
  scrap: null,
  fuel: null,
  leads: true,
  followers: [
    { kind: 'npc', id: 'gang-member', count: 4, bullets: flat(2), scrap: flat(1), fuel: null },
    { kind: 'npc', id: 'vicious-guard-dog', count: 1, bullets: null, scrap: null, fuel: null },
  ],
};
const ROACHES: CrawlLine = {
  kind: 'machine',
  id: 'feral-roach',
  count: 6,
  weight: 1,
  bullets: null,
  scrap: null,
  fuel: null,
  pack: true,
};

/** The test site, waited in and wandered by one line. */
const holding = (line: CrawlLine, ctx: WastesContext = crawlCtx): WastesContext => ({
  ...ctx,
  crawl: {
    ...ctx.crawl,
    sites: ctx.crawl.sites.map((x) =>
      x.id === testSite.id
        ? {
            ...x,
            wanderers: [line],
            levels: x.levels.map((l) => ({
              ...l,
              features: l.features.map((f) => (f.kind === 'foes' ? { ...f, foes: line } : f)),
            })),
          }
        : x,
    ),
  },
});
const gang = holding(GANG);

const six = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => (id === 'a' ? lead() : operator(id)));

/** So many of a crew on the square before the test site's foes, its door open. */
function atTheDoor(size: number, ctx = gang): WastesWorld {
  const w = atSite(six.slice(0, size), ctx);
  enterSite(ctx, w);
  crawlOf(w).at = { x: 2, y: 0 };
  here(ctx, w).state.unlocked.push('0:2,0:e');
  return w;
}
const fightOf = (w: WastesWorld) => crawlOf(w).fight as NonNullable<WastesWorld['crawl']>['fight'];
const numbers = (w: WastesWorld) => [
  fightOf(w)?.count,
  ...(fightOf(w)?.also ?? []).map((g) => g.count),
];

describe('a group waiting in a site', () => {
  it('is sized to those walking the site, as on the road', () => {
    const met = (size: number, line = GANG) => {
      const ctx = holding(line);
      const w = atTheDoor(size, ctx);
      stepCrew(ctx, w, scriptedRng([]), 'forward');
      return numbers(w);
    };
    expect([6, 4, 2, 1].map((n) => met(n))).toEqual([[1, 4, 1], [1, 2], [1], [1]]);
    expect([6, 4, 2].map((n) => met(n, ROACHES))).toEqual([[6], [3], [1]]);
  });

  it('doesn’t count a hacker left behind', () => {
    const w = atTheDoor(4);
    crawlOf(w).hacker = { id: 'd', level: 0, at: { x: 0, y: 0 } };
    const fight = foesFight(gang, w, scriptedRng([]), GANG, null);
    expect(fight.also?.map((g) => g.count)).toEqual([1]);
  });

  it('is named and drawn kind by kind, its leader marked, and pays each kind’s own loot', () => {
    const w = atTheDoor(6);
    stepCrew(gang, w, scriptedRng([]), 'forward');
    expect(crawlTarget(gang, here(gang, w))).toBe(
      'Gang Lieutenant, 4 Gang Members, and Vicious Guard Dog',
    );
    expect(crawlPortrait(gang, fightOf(w) as never).map((f) => f.depth)).toEqual([
      4, 3, 3, 3, 3, 2,
    ]);
    const b = beginCrawlFight(gang, w, s());
    const foes = b.combatants.filter((c) => c.side === 'enemy');
    expect(foes).toHaveLength(6);
    expect(foes.filter((c) => c.role?.leads).map((c) => c.id)).toEqual([
      'gang-lieutenant-or-minor-boss-0',
    ]);
    for (const c of foes) c.status = 'dead';
    b.winner = 'party';
    const { bullets, scrap } = w.stash;
    endCrawlFight(gang, w, b, scriptedRng(Array<number>(9).fill(1)));
    expect(w.log).toContain('The crew wins, and picks up 13 bullets, 4 scrap, and 0 fuel.');
    expect([w.stash.bullets - bullets, w.stash.scrap - scrap]).toEqual([13, 4]);
    expect(Object.values(w.foes)).toEqual(Array(3).fill({ met: 1, beaten: 1 }));
    expect(here(gang, w).state.done).toContain('0:3,0:foes');
  });

  it('is still waiting, all of it, after a save and a reload', () => {
    const w = atTheDoor(6);
    stepCrew(gang, w, scriptedRng([]), 'forward');
    const slot = readWastesSlot(wastesWorldText(w));
    expect(slot).toEqual({ kind: 'world', world: w });
    expect(fightOf(w)).toMatchObject({ key: '0:3,0:foes', leads: true, foes: { weight: 3 } });
    expect(fightOf(w)?.also?.map((g) => g.foes.weight)).toEqual([3, 3]);
  });
});

describe('wanderers and guards', () => {
  it('come as groups too, by chance or by a network’s alarm', () => {
    const w = atTheDoor(6);
    wanderCheck(gang, w, scriptedRng([1, 1]));
    expect(numbers(w)).toEqual([1, 4, 1]);
    expect(fightOf(w)?.key).toBeNull();
    const net = holding(GANG, netCtx());
    const jacked = inside(net, [hacker(), ...six.slice(0, 5)]);
    jacked.net = { site: 'test-site' } as unknown as NonNullable<WastesWorld['net']>;
    here(net, jacked).state.net.alertSteps = 1;
    raiseAlert(net, jacked, scriptedRng([1]));
    expect(numbers(jacked)).toEqual([1, 4, 1]);
  });

  it('are still one kind, whoever comes, in a raider camp', () => {
    const bunk = raiding({ ops: [lead()] });
    bunkAt(shipped, bunk, s([2]), here(shipped, bunk), nth(featuresOf(bunk, 'foes'), 0));
    const patrol = raiding({ ops: [lead()] });
    wanderCheck(shipped, patrol, s([1]));
    for (const [w, kind, count] of [
      [bunk, 'bunk', 2],
      [patrol, 'patrol', 1],
    ] as const) {
      expect(fightOf(w)).toMatchObject({ count, raid: { kind } });
      expect(fightOf(w)).not.toHaveProperty('also');
      expect(fightOf(w)).not.toHaveProperty('leads');
    }
  });
});
