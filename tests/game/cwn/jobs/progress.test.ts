import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { lootCache, workLock } from '../../../../src/game/cwn/crawl/act.ts';
import { beginCrawlFight, endCrawlFight } from '../../../../src/game/cwn/crawl/fight.ts';
import { beatBoss, rungOf } from '../../../../src/game/cwn/crawl/ladder.ts';
import { emptyNet, siteState } from '../../../../src/game/cwn/crawl/levels.ts';
import { enterSite } from '../../../../src/game/cwn/crawl/walk.ts';
import { dropJob, takeJob } from '../../../../src/game/cwn/jobs/board.ts';
import type { JobPlace } from '../../../../src/game/cwn/jobs/content.ts';
import { jobPlace, showTargets, syncJobs } from '../../../../src/game/cwn/jobs/progress.ts';
import { step, takeExit } from '../../../../src/game/cwn/wastes/travel.ts';
import type { WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { scriptedThen } from '../../../helpers/scripted-rng.ts';
import type { Rng } from '../../../../src/rules/rng.ts';
import { atSite, crawlCtx } from '../crawl/helpers.ts';
import { ctx } from '../wastes/helpers.ts';
import { at, crew, done, rng, withJob } from './helpers.ts';

const high: Rng = { next: () => 0.999, int: (_min, max) => max, state: () => [1, 2, 3, 4] };

/** Beats a boss with a fight in its site, as the crew would. */
function winBossFight(c: WastesContext, w: WastesWorld, rung: string): void {
  const { site, guards, core } = rungOf(c, rung);
  w.crawl = {
    site,
    level: 0,
    at: { x: 0, y: 0 },
    facing: 'n',
    minutes: 0,
    alerted: false,
    seen: {},
    hacker: null,
    link: null,
    raid: null,
    fight: { key: null, foes: guards, sentry: core, rung, count: 1 },
  };
  siteState(c, w, c.crawl.sites.find((s) => s.id === site) as (typeof c.crawl.sites)[number]);
  const b = beginCrawlFight(c, w, rng());
  for (const x of b.combatants.filter((y) => y.side === 'enemy')) x.status = 'dead';
  b.winner = 'party';
  endCrawlFight(c, w, b, rng());
  w.crawl = null;
}

describe('a kill job', () => {
  it('pays into the rig the moment the boss falls, and opens the next', () => {
    const w = at(done(crew(), 'transit-records'), 'rustwater');
    takeJob(ctx, w, rng(), 'job-razor');
    at(w, 'chop-shop');
    winBossFight(ctx, w, 'razor');
    expect(w.quests['job-razor']).toMatchObject({ status: 'done', step: 1 });
    const log = w.log.slice(w.log.indexOf(rungOf(ctx, 'razor').intel));
    expect(log).toContain('Dez Marchetti pays for Razor Kane: 400 bullets, 60 scrap.');
    expect(log.at(-4)).toBe(
      'Razor Kane: Razor Kane is finished. Rigs will make it to Rustwater again.',
    );
    // The ladder alone gives experience for the boss.
    expect(w.crew.every((o) => o.xp === 3)).toBe(true);
    expect(takeJob(ctx, at(w, 'cul-de-sac-seven'), rng(), 'job-dogfather')).toBeNull();
    expect(w.explored['dead-suburbs']).toContain('26,18');
  });

  it('pays on taking it when the boss is already beaten', () => {
    const w = at(done(crew(), 'transit-records'), 'rustwater');
    beatBoss(ctx, w, 'razor', rng());
    const { bullets, scrap } = w.stash;
    expect(takeJob(ctx, w, rng(), 'job-razor')).toBeNull();
    expect(w.stash).toMatchObject({ bullets: bullets + 400, scrap: scrap + 60 });
    expect(w.quests['job-razor']?.status).toBe('done');
    syncJobs(ctx, w, rng());
    expect(w.stash.bullets).toBe(bullets + 400);
  });

  it('moves one job with each boss, leaving the rest', () => {
    const w = at(done(crew(), 'transit-records'), 'rustwater');
    takeJob(ctx, w, rng(), 'job-razor');
    beatBoss(ctx, w, 'dogfather', rng());
    syncJobs(ctx, w, rng());
    expect(w.quests['job-razor']?.status).toBe('active');
  });
});

describe('a clear job', () => {
  const cleared = (w: WastesWorld, epoch: number) => {
    w.sites['saint-agnes'] = {
      epoch,
      done: [],
      unlocked: [],
      spotted: [],
      cleared: true,
      net: emptyNet(),
    };
  };

  it('waits at its payer once the site is clear, and stays done after a restock', () => {
    const w = at(crew(), 'cul-de-sac-seven');
    takeJob(ctx, w, rng(), 'saint-agnes-clear');
    syncJobs(ctx, w, rng());
    expect(w.quests['saint-agnes-clear']?.status).toBe('active');
    cleared(w, 0);
    syncJobs(ctx, w, rng());
    expect(w.quests['saint-agnes-clear']?.status).toBe('ready');
    expect(w.log.at(-1)).toBe(
      'Quiet at Saint Agnes: done. Return to June Abara in Cul-de-Sac Seven for the reward.',
    );
    w.day = 60;
    syncJobs(ctx, w, rng());
    expect(w.quests['saint-agnes-clear']?.status).toBe('ready');
    expect(jobPlace(ctx, w, 'saint-agnes-clear')?.site.id).toBe('cul-de-sac-seven');
  });

  it('counts a site cleared before it was taken only until that restocks', () => {
    const w = at(crew(), 'cul-de-sac-seven');
    cleared(w, 0);
    w.day = 60;
    takeJob(ctx, w, rng(), 'saint-agnes-clear');
    expect(w.quests['saint-agnes-clear']?.status).toBe('active');
    const early = at(crew(), 'cul-de-sac-seven');
    cleared(early, 0);
    takeJob(ctx, early, rng(), 'saint-agnes-clear');
    expect(early.quests['saint-agnes-clear']?.status).toBe('ready');
  });
});

describe('a cargo run', () => {
  it('ends on arriving, before anything met there, and waits for the payer', () => {
    const w = at(done(crew(), 'transit-records', 'job-razor'), 'rustwater');
    takeJob(ctx, w, rng(), 'cargo-suburbs');
    at(w, 'cul-de-sac-seven');
    w.position = { col: 8, row: 8 };
    // Passing the same hex on another map is not arriving.
    w.map = 'city-edge';
    syncJobs(ctx, w, rng());
    expect(w.quests['cargo-suburbs']?.status).toBe('active');
    w.map = 'dead-suburbs';
    w.scouted = { '8,7': 0 };
    expect(step(ctx, w, { col: 8, row: 7 }, rng())).toBeNull();
    expect(w.quests['cargo-suburbs']?.status).toBe('ready');
    expect(w.stash.cargo).toEqual([]);
    const reached = w.log.indexOf('The rig reaches Cul-de-Sac Seven.');
    expect(w.log[reached + 1]).toBe(
      'Water Filters East: done. Return to June Abara in Cul-de-Sac Seven for the reward.',
    );
    expect(w.encounter).not.toBeNull();
  });

  it('ends on a highway that comes out at its settlement', () => {
    const maps = structuredClone(ctx.content.maps);
    const exit = maps.find((m) => m.id === 'city-edge')?.exits[0];
    if (!exit) throw new Error('missing content');
    exit.to = { map: 'dead-suburbs', col: 8, row: 7 };
    const c = { ...ctx, content: { ...ctx.content, maps } };
    const w = at(done(crew(), 'transit-records', 'job-razor'), 'rustwater');
    takeJob(c, w, rng(), 'cargo-suburbs');
    w.position = { col: exit.col, row: exit.row };
    expect(takeExit(c, w, rng())).toBeNull();
    expect(w.quests['cargo-suburbs']?.status).toBe('ready');
    expect(w.stash.cargo).toEqual([]);
  });

  it('carries on to a second stop', () => {
    const c = withJob({
      objectives: [
        { kind: 'deliver', item: 'salt', to: 'rustwater', text: 'x' },
        { kind: 'deliver', item: 'wire', to: 'sawtooth-market', text: 'On to the market.' },
      ],
    });
    const w = crew(c);
    takeJob(c, w, rng(), 'odd-job');
    syncJobs(c, at(w, 'rustwater'), rng());
    expect(w.stash.cargo).toEqual([{ job: 'odd-job', item: 'wire' }]);
    expect(w.log.at(-1)).toBe('Odd job: On to the market.');
    expect(jobPlace(c, w, 'odd-job')?.site.id).toBe('sawtooth-market');
  });
});

describe('an item fetch', () => {
  const c: WastesContext = {
    ...withJob({
      objectives: [{ kind: 'fetch', site: 'test-site', item: 'a fuse', text: 'x', back: 'y' }],
    }),
    content: crawlCtx.content,
    crawl: crawlCtx.crawl,
  };
  const jobs = {
    ...c.jobs,
    givers: c.jobs.givers.map((g) => (g.id === 'imani-cole' ? { ...g, site: 'gate' } : g)),
  };
  const items = { ...c, jobs };
  const inside = (cell: { x: number; y: number }) => {
    const w = atSite(undefined, items);
    w.quests['odd-job'] = { status: 'active', step: 0, acceptedDay: 1 };
    enterSite(items, w);
    Object.assign(w.crawl as object, { at: cell });
    return w;
  };

  it('is in the first cache opened, and no other', () => {
    const w = inside({ x: 1, y: 0 });
    w.explored = {};
    expect(lootCache(items, w, scriptedThen([], high))).toBeNull();
    expect(w.stash.cargo).toEqual([{ job: 'odd-job', item: 'a fuse' }]);
    expect(w.log.at(-1)).toBe('The crew finds a fuse.');
    const gate = jobPlace(items, w, 'odd-job');
    expect(w.explored[gate?.map.id as string]).toContain(`${gate?.site.col},${gate?.site.row}`);
    expect(jobPlace(items, w, 'odd-job')?.site.id).toBe('gate');
    Object.assign(w.crawl as object, { at: { x: 0, y: 1 } });
    expect(workLock(items, w, scriptedThen([6, 6], high), 'pick')).toBeNull();
    expect(w.stash.cargo).toHaveLength(1);
  });

  it('is in a safe opened first, and found again if the job is given up and retaken', () => {
    const w = inside({ x: 0, y: 1 });
    w.explored = {};
    expect(workLock(items, w, scriptedThen([6, 6], high), 'pick')).toBeNull();
    const { map, site } = jobPlace(items, w, 'odd-job') as JobPlace;
    expect([site.id, w.explored[map.id]]).toEqual([
      'gate',
      expect.arrayContaining([`${site.col},${site.row}`]),
    ]);
    expect(w.stash.cargo).toEqual([{ job: 'odd-job', item: 'a fuse' }]);
    dropJob(items, w, 'odd-job');
    expect(w.stash.cargo).toEqual([]);
    w.quests['odd-job'] = { status: 'active', step: 0, acceptedDay: 2 };
    Object.assign(w.crawl as object, { at: { x: 1, y: 0 } });
    lootCache(items, w, scriptedThen([], high));
    expect(w.stash.cargo).toEqual([{ job: 'odd-job', item: 'a fuse' }]);
  });
});

describe('where jobs lead', () => {
  it('shows a datafile’s site, then its buyer once the crew has one', () => {
    const w = crew();
    expect(jobPlace(ctx, w, 'transit-records')).toBeNull();
    takeJob(ctx, w, rng(), 'transit-records');
    expect(jobPlace(ctx, w, 'transit-records')?.site.name).toBe('Old Transit Hub');
    w.stash.paydata = [{ site: 'transit-hub', value: 500 }];
    expect(jobPlace(ctx, w, 'transit-records')?.site.name).toBe('Gate Nine');
    done(w, 'transit-records');
    expect(jobPlace(ctx, w, 'transit-records')).toBeNull();
  });

  it('marks a target missing from an older save’s chart, once', () => {
    const w = crew();
    w.quests['transit-records'] = { status: 'active', step: 0, acceptedDay: 1 };
    w.explored = {};
    showTargets(ctx, w);
    showTargets(ctx, w);
    expect(w.explored).toEqual({ 'city-edge': ['12,7'] });
    // With the file already in the rig, its source is charted as well as its buyer.
    w.explored = {};
    w.stash.paydata = [{ site: 'transit-hub', value: 500 }];
    showTargets(ctx, w);
    expect(w.explored).toEqual({ 'city-edge': ['2,12', '12,7'] });
  });
});
