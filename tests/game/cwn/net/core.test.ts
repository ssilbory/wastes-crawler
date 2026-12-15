import { describe, expect, it } from 'vitest';
import type { CrawlSite } from '../../../../src/data/schemas/cwn/index.ts';
import { here } from '../../../../src/game/cwn/crawl/levels.ts';
import { stepCrew } from '../../../../src/game/cwn/crawl/walk.ts';
import { moveNode } from '../../../../src/game/cwn/net/actions.ts';
import { coreDifficulty } from '../../../../src/game/cwn/net/core.ts';
import { networkOf, nodesOf } from '../../../../src/game/cwn/net/graph.ts';
import { runProgram } from '../../../../src/game/cwn/net/programs.ts';
import { jackIn } from '../../../../src/game/cwn/net/session.ts';
import type { WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { nth } from '../combat/helpers.ts';
import { lead, testSite } from '../crawl/helpers.ts';
import { hacker, inside, netCtx, s } from './helpers.ts';

const KEY = '0:3,1:boss';
const top = nth(testSite.levels, 0);
const site: CrawlSite = {
  ...testSite,
  levels: [
    { ...top, features: [...top.features, { kind: 'boss', at: { x: 3, y: 1 }, rung: 'warden' }] },
    nth(testSite.levels, 1),
  ],
};
const base = netCtx();
const ctx: WastesContext = {
  ...base,
  crawl: { ...base.crawl, sites: base.crawl.sites.map((x) => (x.id === site.id ? site : x)) },
};

/** Jacked in at the terminal, the avatar moved into the core's node. */
function atCore() {
  const w = inside(ctx, [hacker({ loaded: ['sabotage', 'machine', 'unlock', 'door'] }), lead()]);
  stepCrew(ctx, w, s(), 'forward');
  stepCrew(ctx, w, s(), 'forward');
  jackIn(ctx, w, 'h', { wireless: null, remote: false });
  moveNode(ctx, w, s(), KEY);
  return w;
}
const net = (w: ReturnType<typeof atCore>) => w.net as NonNullable<typeof w.net>;
const run = (w: ReturnType<typeof atCore>, verb: string, subject: string, faces: number[] = []) => {
  net(w).main = false;
  return runProgram(ctx, w, s(faces), verb, subject, KEY, 'main');
};

describe('the Warden core in the network (CWN 4.3.3, 4.3.4; Sam’s calls, 7d)', () => {
  it('is a node on its level, at the site’s security plus the core’s bonus', () => {
    const w = atCore();
    const core = nodesOf(ctx, here(ctx, w), 0).find((n) => n.key === KEY);
    expect([core?.kind, core?.name, core?.barrier]).toEqual(['core', 'The Warden core', false]);
    expect(net(w).node).toBe(KEY);
    const n = networkOf(ctx, 'test-site') as NonNullable<ReturnType<typeof networkOf>>;
    expect(coreDifficulty(ctx, w, n)).toBe(8 + ctx.networks.rules.coreBonus);
    (w.sites['test-site'] as NonNullable<(typeof w.sites)[string]>).net.alertSteps = 2;
    expect(coreDifficulty(ctx, w, n)).toBe(8 + ctx.networks.rules.coreBonus + 1);
  });

  it('takes Sabotage Machine and nothing else', () => {
    const w = atCore();
    expect(run(w, 'unlock', 'door')).toBe("Door doesn't fit a core");
    expect(run(w, 'unlock', 'machine')).toBe('that does nothing here');
  });

  it('goes dark on a hit: the rung beaten, its loot and the guards’ leavings, as if smashed', () => {
    const w = atCore();
    const scrap = w.stash.scrap;
    expect(run(w, 'sabotage', 'machine')).toBeNull();
    expect(net(w).log.at(-1)).toBe(
      'Sabotage Machine burns through the core. The Warden goes dark.',
    );
    expect(w.ladder.beaten).toContain('warden');
    const state = w.sites['test-site'] as NonNullable<(typeof w.sites)[string]>;
    expect([state.done.includes(KEY), state.net.devices[KEY]]).toEqual([
      true,
      { state: 'sabotaged' },
    ]);
    expect(w.stash.scrap).toBeGreaterThan(scrap);
    expect(w.log.some((l) => l.includes('for shutting down the core'))).toBe(true);
    expect(w.log.some((l) => l.includes('its guards stand down'))).toBe(true);
    expect((w.crawl as NonNullable<typeof w.crawl>).fight).toBeNull();
    expect(run(w, 'sabotage', 'machine')).toBe('the core is already dead');
  });

  it('pays the job to kill it on the spot', () => {
    const w = atCore();
    w.quests['job-warden'] = { status: 'active', step: 0, acceptedDay: 1 };
    expect(run(w, 'sabotage', 'machine')).toBeNull();
    expect(w.quests['job-warden']?.status).toBe('done');
    expect(w.log).toContain('Brine pays for The Warden: 2500 bullets, 400 scrap.');
  });

  it('wakes on a miss: the alarm, and the core and its guards on the crew', () => {
    const w = atCore();
    expect(run(w, 'sabotage', 'machine', [1, 1])).toBeNull();
    const crawl = w.crawl as NonNullable<typeof w.crawl>;
    expect(crawl.fight).toMatchObject({ key: KEY, sentry: 'ai-core', rung: 'warden' });
    expect(crawl.alerted).toBe(true);
    expect((w.sites['test-site'] as NonNullable<(typeof w.sites)[string]>).net.alertSteps).toBe(2);
    expect(w.ladder.beaten).not.toContain('warden');
    expect(run(w, 'sabotage', 'machine')).toBe('the crew has a fight on its hands');
  });
});
