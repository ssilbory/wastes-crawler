import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { beatBoss } from '../../../../src/game/cwn/crawl/ladder.ts';
import { dropJob, handInJob, takeJob } from '../../../../src/game/cwn/jobs/board.ts';
import { jobOf } from '../../../../src/game/cwn/jobs/content.ts';
import { levelHint, nextJobs, nextLines } from '../../../../src/game/cwn/jobs/next.ts';
import { loseEscort, syncJobs } from '../../../../src/game/cwn/jobs/progress.ts';
import { leaveRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { sellPaydata } from '../../../../src/game/cwn/wastes/paydata.ts';
import { stockSeats } from '../../../../src/game/cwn/wastes/rig-design.ts';
import { ctx } from '../wastes/helpers.ts';
import { crewOf } from '../wastes/passenger-helpers.ts';
import { at, crew, done, rng, withJob } from './helpers.ts';

const ids = (w: WastesWorld, c = ctx) => nextJobs(c, w).map((j) => j.id);
const nexts = (w: WastesWorld) => w.log.filter((l) => l.startsWith('Next: '));
const DEZ = 'Next: see Dez Marchetti at Rustwater, The City Edge (14,12), about Razor Kane.';
const RAZOR_OPENS = [
  'Next: see June Abara at Cul-de-Sac Seven, The Dead Suburbs (8,7), about The Dogfather.',
  'Next: see Dez Marchetti at Rustwater, The City Edge (14,12), about Water Filters East.',
  'Next: see Old Pilar at Sawtooth Market, The City Edge (20,4), about A Midwife for the Cul-de-Sac.',
];

describe('the next jobs', () => {
  it('start at the job that opens the ladder, until it is taken', () => {
    const w = crew();
    expect(ids(w)).toEqual(['transit-records']);
    takeJob(ctx, w, rng(), 'transit-records');
    expect(ids(w)).toEqual([]);
    expect(ids(done(w, 'transit-records'))).toEqual(['job-razor']);
  });

  it('put the next boss’s job first, then those finished jobs opened, with no side jobs', () => {
    const w = done(crew(), 'transit-records', 'job-razor');
    w.ladder.beaten = ['razor'];
    expect(ids(w)).toEqual(['job-dogfather', 'cargo-suburbs', 'escort-midwife']);
    w.quests['job-dogfather'] = { status: 'active', step: 0, acceptedDay: 1 };
    expect(ids(w)).toEqual(['cargo-suburbs', 'escort-midwife']);
  });

  it('count a beaten boss’s job as done, and still offer it', () => {
    const w = crew();
    w.ladder.beaten = ['razor'];
    expect(ids(w)).toEqual(['job-dogfather', 'cargo-suburbs', 'escort-midwife']);
    w.ladder.beaten = ['razor', 'dogfather'];
    expect(ids(w)).toEqual([
      'job-halvorsen',
      'cargo-suburbs',
      'job-dogfather',
      'escort-midwife',
      'escort-bookkeeper',
    ]);
  });

  it('send the crew to the job behind a locked one', () => {
    const jobs = ctx.jobs.jobs.map((j) =>
      j.id === 'job-dogfather'
        ? { ...j, prerequisites: { quests: ['heap-regulator'], minLevel: 1 } }
        : j,
    );
    const c = { ...ctx, jobs: { ...ctx.jobs, jobs } };
    const w = done(crew(c), 'transit-records', 'job-razor');
    w.ladder.beaten = ['razor'];
    expect(ids(w, c)[0]).toBe('heap-regulator');
    w.quests['heap-regulator'] = { status: 'active', step: 0, acceptedDay: 1 };
    expect(ids(w, c)).toEqual(['cargo-suburbs', 'escort-midwife']);
  });

  it('keep an abandoned job, but not one lost for good', () => {
    const w = at(done(crew(), 'transit-records', 'job-razor'), 'sawtooth-market');
    w.ladder.beaten = ['razor'];
    takeJob(ctx, w, rng(), 'escort-midwife');
    expect(ids(w)).toEqual(['job-dogfather', 'cargo-suburbs']);
    dropJob(ctx, w, 'escort-midwife');
    expect(ids(w)).toContain('escort-midwife');
    takeJob(ctx, w, rng(), 'escort-midwife');
    loseEscort(ctx, w, 'escort-midwife', 'put off.');
    expect(ids(w)).toEqual(['job-dogfather', 'cargo-suburbs']);
  });

  it('keep an escort the rig has no seat for yet', () => {
    const w = done(crewOf(stockSeats(ctx)), 'transit-records', 'job-razor');
    expect(ids(w)).toContain('escort-midwife');
  });

  it('keep an escort for a party away from the rig', () => {
    const w = at(done(crew(), 'transit-records', 'job-razor'), 'rustwater');
    w.ladder.beaten = ['razor'];
    const before = ids(w);
    expect(leaveRig(ctx, w, { stay: ['b'] })).toBeNull();
    expect(ids(w)).toEqual(before);
    expect(before).toContain('escort-midwife');
  });

  it('keep a job short of a crew level, and say the level', () => {
    const c = withJob({ prerequisites: { quests: ['transit-records'], minLevel: 3 } });
    const w = done(crew(c), 'transit-records');
    expect(ids(w, c)).toEqual(['job-razor', 'odd-job']);
    const odd = jobOf(c.jobs, 'odd-job');
    expect(nextLines(c, w, jobOf(c.jobs, 'transit-records'))).toEqual([
      DEZ,
      'Next: see Sergeant Imani Cole at Gate Nine, The City Edge (2,12), about Odd job. It needs a crew of level 3.',
    ]);
    w.crew = w.crew.map((o) => ({ ...o, level: 3 }));
    expect(levelHint(w, odd)).toBe('');
  });

  it('are none once the ladder is climbed and every job done', () => {
    const w = done(crew(), ...ctx.jobs.jobs.map((j) => j.id));
    w.ladder.beaten = ctx.ladder.rungs.map((r) => r.id);
    expect(ids(w)).toEqual([]);
  });

  it('follow the magical world’s own ladder', () => {
    const w = at(crew(), 'last-haven');
    expect(ids(w)).toEqual(['job-vr-drone']);
    takeJob(ctx, w, rng(), 'job-vr-drone');
    beatBoss(ctx, w, 'vr-drone', rng());
    syncJobs(ctx, w, rng());
    expect(nexts(w)).toEqual([
      'Next: see Hob Tarrow at Mirefold, The Blighted Edge (16,6), about Sister Marrow.',
      'Next: see Ines Calloway at Last Haven, The Blighted Edge (3,12), about A Second Shovel.',
    ]);
  });
});

describe('the log when a job is done', () => {
  it('points on from Transit records, handed in or sold from the Hacking page', () => {
    for (const finish of [handInJob, null]) {
      const w = crew();
      takeJob(ctx, w, rng(), 'transit-records');
      w.stash.paydata = [{ site: 'transit-hub', value: 500 }];
      const why = finish
        ? finish(ctx, w, rng(), 'transit-records')
        : sellPaydata(ctx, w, 0, 'credits');
      expect(why).toBeNull();
      expect(w.log.at(-1)).toBe(DEZ);
      expect(nexts(w)).toHaveLength(1);
    }
  });

  it('names all three jobs Razor Kane’s opens, paid in the field', () => {
    const w = at(done(crew(), 'transit-records'), 'rustwater');
    takeJob(ctx, w, rng(), 'job-razor');
    at(w, 'chop-shop');
    beatBoss(ctx, w, 'razor', rng());
    expect(nexts(w)).toEqual([]);
    syncJobs(ctx, w, rng());
    expect(w.log.slice(-3)).toEqual(RAZOR_OPENS);
  });

  it('names them for a boss the party is paid for on foot, with the rig parked behind it', () => {
    const w = at(done(crew(), 'transit-records'), 'rustwater');
    takeJob(ctx, w, rng(), 'job-razor');
    expect(leaveRig(ctx, w, { stay: ['b'] })).toBeNull();
    const { bullets } = w.away as NonNullable<WastesWorld['away']>;
    const atRig = w.stash.bullets;
    at(w, 'chop-shop');
    beatBoss(ctx, w, 'razor', rng());
    syncJobs(ctx, w, rng());
    expect(w.log.slice(-3)).toEqual(RAZOR_OPENS);
    expect(w.away).toMatchObject({ bullets: bullets + 400, finds: { scrap: 60 } });
    expect(w.stash.bullets).toBe(atRig);
  });

  it('names them for a boss beaten before its job was taken', () => {
    const w = at(done(crew(), 'transit-records'), 'rustwater');
    beatBoss(ctx, w, 'razor', rng());
    takeJob(ctx, w, rng(), 'job-razor');
    expect(nexts(w)).toEqual(RAZOR_OPENS);
  });

  it('names nothing after a job that opens none, or the last', () => {
    const w = at(done(crew(), 'transit-records', 'job-razor'), 'cul-de-sac-seven');
    w.quests['cargo-suburbs'] = { status: 'ready', step: 1, acceptedDay: 1 };
    expect(handInJob(ctx, w, rng(), 'cargo-suburbs')).toBeNull();
    expect(nexts(w)).toEqual([]);
    at(done(w, 'job-dogfather', 'job-halvorsen', 'job-rattlesnake'), 'saltlick');
    takeJob(ctx, w, rng(), 'job-warden');
    w.ladder.beaten = ctx.ladder.rungs.map((r) => r.id);
    syncJobs(ctx, w, rng());
    expect(w.quests['job-warden']?.status).toBe('done');
    expect(nexts(w)).toEqual([]);
  });
});
