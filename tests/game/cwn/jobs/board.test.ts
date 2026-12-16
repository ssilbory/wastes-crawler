import { describe, expect, it } from 'vitest';
import {
  cannotHandIn,
  dropJob,
  handInJob,
  jobBoard,
  jobGiversHere,
  takeJob,
} from '../../../../src/game/cwn/jobs/board.ts';
import { emptyNet } from '../../../../src/game/cwn/crawl/levels.ts';
import { jobOf } from '../../../../src/game/cwn/jobs/content.ts';
import { cannotTake, jobTaken } from '../../../../src/game/cwn/jobs/open.ts';
import { syncJobs } from '../../../../src/game/cwn/jobs/progress.ts';
import { buyRemoteLink, sellPaydata } from '../../../../src/game/cwn/wastes/paydata.ts';
import { parseWastesWorld, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import { priceHere } from '../../../../src/game/cwn/wastes/sites.ts';
import { wastesHexInfo } from '../../../../src/render/wastes-info.ts';
import { nth } from '../combat/helpers.ts';
import { ctx } from '../wastes/helpers.ts';
import { at, crew, done, rng, withJob } from './helpers.ts';

const ids = (w: ReturnType<typeof crew>, giver: string) => jobBoard(ctx, w, giver).map((j) => j.id);

describe('a giver’s board', () => {
  it('lists who offers work where the rig stands', () => {
    const w = crew();
    expect(jobGiversHere(ctx, w).map((g) => g.name)).toEqual(['Sergeant Imani Cole']);
    w.position = { col: 3, row: 12 };
    expect(jobGiversHere(ctx, w)).toEqual([]);
  });

  it('keeps a job until it is paid, with its payer from when it is under way', () => {
    const w = at(done(crew(), 'transit-records', 'job-razor'), 'rustwater');
    expect(ids(w, 'dez-marchetti')).toEqual(['cargo-suburbs']);
    expect(ids(w, 'june-abara')).toEqual([
      'job-dogfather',
      'saint-agnes-clear',
      'escort-bookkeeper',
    ]);
    expect(takeJob(ctx, w, rng(), 'cargo-suburbs')).toBeNull();
    expect(ids(w, 'june-abara')).toContain('cargo-suburbs');
    w.quests['cargo-suburbs'] = { status: 'ready', step: 1, acceptedDay: 1 };
    expect(ids(w, 'june-abara')).toContain('cargo-suburbs');
    done(w, 'cargo-suburbs');
    expect(ids(w, 'dez-marchetti')).toEqual([]);
    expect(ids(w, 'june-abara')).not.toContain('cargo-suburbs');
    // What a finished job opened stays on its board.
    expect(ids(w, 'imani-cole')).toEqual(['transit-records']);
  });
});

describe('taking a job', () => {
  it('needs its giver, a quiet moment, and the jobs before it', () => {
    const w = at(crew(), 'rustwater');
    const razor = jobOf(ctx.jobs, 'job-razor');
    expect(takeJob(ctx, w, rng(), 'transit-records')).toBe('Sergeant Imani Cole isn’t here');
    expect(cannotTake(ctx, w, razor)).toBe('First: Transit records.');
    expect(takeJob(ctx, w, rng(), 'job-razor')).toBe('First: Transit records.');
    w.over = true;
    expect(takeJob(ctx, w, rng(), 'job-razor')).toBe('the game is over');
    expect(w.quests).toEqual({});
  });

  it('goes by the living crew’s average level', () => {
    const hard = withJob({ prerequisites: { quests: [], minLevel: 3 } });
    const w = crew(hard);
    const job = jobOf(hard.jobs, 'odd-job');
    expect(cannotTake(hard, w, job)).toBe('Needs a crew of level 3.');
    w.crew = w.crew.map((o, i) => ({ ...o, level: i === 0 ? 4 : 1 }));
    expect(cannotTake(hard, w, job)).toBeNull();
  });

  it('marks the target’s hex on its map, and never a site the ladder hides', () => {
    const w = at(done(crew(), 'transit-records', 'job-razor'), 'rustwater');
    expect(takeJob(ctx, w, rng(), 'cargo-suburbs')).toBeNull();
    expect(w.explored['dead-suburbs']).toEqual(['8,7']);
    const hidden = withJob({ objectives: [{ kind: 'kill', rung: 'warden', text: 'x' }] });
    const x = crew(hidden);
    const seen = structuredClone(x.explored);
    expect(takeJob(hidden, x, rng(), 'odd-job')).toBeNull();
    expect(x.explored).toEqual(seen);
  });
});

describe('a boss beaten before its job is done', () => {
  const open = (w: ReturnType<typeof crew>, c = ctx) =>
    c.jobs.jobs
      .filter((j) => j.prerequisites.quests.length > 0 && cannotTake(c, w, j) === null)
      .map((j) => j.id);
  const beat = (...rungs: string[]) => {
    const w = crew();
    w.ladder.beaten = rungs;
    return w;
  };

  it('opens the jobs after its own, in either world', () => {
    expect(open(crew())).toEqual([]);
    // Razor's own job still waits on Transit records, which is no hunt.
    expect(open(beat('razor')).sort()).toEqual([
      'cargo-suburbs',
      'escort-midwife',
      'job-dogfather',
    ]);
    expect(open(beat('vr-drone')).sort()).toEqual(['escort-gravedigger', 'job-spirit-caller']);
  });

  it('opens what follows each of several bosses', () => {
    expect(open(beat('razor', 'dogfather')).sort()).toEqual([
      'cargo-suburbs',
      'escort-bookkeeper',
      'escort-midwife',
      'job-dogfather',
      'job-halvorsen',
    ]);
    expect(open(beat('vr-drone', 'spirit-caller')).sort()).toEqual([
      'cargo-gristmill',
      'escort-gravedigger',
      'job-orc-warboss',
      'job-spirit-caller',
    ]);
  });

  it('counts with its job under way or given up', () => {
    const w = beat('razor');
    for (const status of ['active', 'failed'] as const) {
      w.quests['job-razor'] = { status, step: 0, acceptedDay: 1 };
      expect(cannotTake(ctx, w, jobOf(ctx.jobs, 'job-dogfather'))).toBeNull();
    }
  });

  it('opens nothing for a job with more to it than the boss, or a crew short of the level', () => {
    const hunt = { kind: 'kill' as const, rung: 'razor', text: 'x' };
    const mixed = withJob({
      objectives: [hunt, { kind: 'deliver', item: 'x', to: 'rustwater', text: 'x' }],
    });
    const after = (c: typeof ctx, minLevel: number) => {
      const job = { ...jobOf(c.jobs, 'odd-job'), id: 'after' };
      return { ...job, prerequisites: { quests: ['odd-job'], minLevel } };
    };
    const w = beat('razor');
    expect(cannotTake(mixed, w, after(mixed, 1))).toBe('First: Odd job.');
    const plain = withJob({ objectives: [hunt] });
    expect(cannotTake(plain, w, after(plain, 3))).toBe('Needs a crew of level 3.');
  });

  it('leaves the skipped job on its board, to pay once taken', () => {
    for (const [rung, id, giver, site] of [
      ['dogfather', 'job-dogfather', 'june-abara', 'cul-de-sac-seven'],
      ['vr-drone', 'job-vr-drone', 'ines-calloway', 'last-haven'],
    ] as const) {
      const w = at(beat('razor', rung), site);
      expect(w.quests).toEqual({});
      expect(ids(w, giver)).toContain(id);
      const { bullets } = w.stash;
      const { reward } = jobOf(ctx.jobs, id);
      expect(takeJob(ctx, w, rng(), id)).toBeNull();
      expect(w.quests[id]?.status).toBe('done');
      expect(w.stash.bullets).toBe(bullets + reward.bullets);
      expect(ids(w, giver)).not.toContain(id);
    }
  });
});

describe('giving a job up', () => {
  it('gives up its cargo, and only that job’s, and it can be taken again', () => {
    const w = at(done(crew(), 'transit-records', 'job-razor'), 'rustwater');
    w.stash.cargo = [{ job: 'heap-regulator', item: 'a pump regulator' }];
    takeJob(ctx, w, rng(), 'cargo-suburbs');
    expect(w.stash.cargo).toHaveLength(2);
    expect(w.log.at(-1)).toBe(
      'The crew takes on Water Filters East. They carry a crate of water filters.',
    );
    expect(takeJob(ctx, w, rng(), 'cargo-suburbs')).toBe('Already taken.');
    expect(dropJob(ctx, w, 'cargo-suburbs')).toBeNull();
    expect(w.stash.cargo).toEqual([{ job: 'heap-regulator', item: 'a pump regulator' }]);
    expect(w.log.at(-1)).toBe('Water Filters East has failed: abandoned.');
    expect(jobTaken(ctx, w, jobOf(ctx.jobs, 'cargo-suburbs'))).toBe(false);
    expect(dropJob(ctx, w, 'cargo-suburbs')).toBe('That job is not under way.');
    w.day = 9;
    expect(takeJob(ctx, w, rng(), 'cargo-suburbs')).toBeNull();
    expect(w.quests['cargo-suburbs']).toEqual({ status: 'active', step: 0, acceptedDay: 9 });
    expect(w.stash.cargo).toHaveLength(2);
  });

  it('never lets a finished job be taken again', () => {
    const w = at(done(crew(), 'transit-records', 'job-razor'), 'rustwater');
    expect(takeJob(ctx, w, rng(), 'job-razor')).toBe('Already taken.');
  });
});

describe('handing a job in', () => {
  it('is refused away from the payer, or before it is finished', () => {
    const w = at(crew(), 'sawtooth-market');
    takeJob(ctx, w, rng(), 'heap-regulator');
    expect(cannotHandIn(ctx, w, 'heap-regulator')).toBe('The Pump Regulator isn’t finished');
    expect(handInJob(ctx, w, rng(), 'heap-regulator')).toBe('The Pump Regulator isn’t finished');
    w.stash.cargo = [{ job: 'heap-regulator', item: 'a pump regulator' }];
    expect(cannotHandIn(ctx, w, 'heap-regulator')).toBeNull();
    at(w, 'rustwater');
    expect(cannotHandIn(ctx, w, 'heap-regulator')).toBe('Old Pilar isn’t here');
    expect(handInJob(ctx, w, rng(), 'heap-regulator')).toBe('Old Pilar isn’t here');
  });

  it('is for the payer alone, not the giver who offered the job', () => {
    const w = at(crew(), 'rustwater');
    w.quests['cargo-suburbs'] = { status: 'ready', step: 1, acceptedDay: 1 };
    expect(jobBoard(ctx, w, 'dez-marchetti').map((j) => j.id)).toContain('cargo-suburbs');
    expect(cannotHandIn(ctx, w, 'cargo-suburbs')).toBe('June Abara isn’t here');
    expect(handInJob(ctx, w, rng(), 'cargo-suburbs')).toBe('June Abara isn’t here');
    expect(cannotHandIn(ctx, at(w, 'cul-de-sac-seven'), 'cargo-suburbs')).toBeNull();
  });

  it('takes the item and pays, with experience for each operator', () => {
    const w = at(crew(), 'sawtooth-market');
    takeJob(ctx, w, rng(), 'heap-regulator');
    w.stash.cargo = [{ job: 'heap-regulator', item: 'a pump regulator' }];
    const { bullets, scrap } = w.stash;
    expect(handInJob(ctx, w, rng(), 'heap-regulator')).toBeNull();
    expect(w.stash).toMatchObject({ bullets: bullets + 100, scrap: scrap + 20, cargo: [] });
    expect(w.crew.map((o) => o.xp)).toEqual([1, 1]);
    expect(w.quests['heap-regulator']?.status).toBe('done');
    expect(w.log.slice(-3)).toEqual([
      'Old Pilar pays for The Pump Regulator: 100 bullets, 20 scrap.',
      'The crew earns 1 experience for The Pump Regulator.',
      'The Pump Regulator: The pump coughs, catches, and runs. Sawtooth Market has water.',
    ]);
  });

  it('keeps a datafile asked for, without selling it', () => {
    const w = at(crew(), 'last-stop');
    takeJob(ctx, w, rng(), 'silo-logs');
    w.stash.paydata = [
      { site: 'transit-hub', value: 500 },
      { site: 'the-silo', value: 4000 },
      { site: 'the-silo', value: 4000 },
    ];
    expect(handInJob(ctx, w, rng(), 'silo-logs')).toBeNull();
    expect(w.stash.paydata.map((p) => p.site)).toEqual(['transit-hub', 'the-silo']);
    expect(w.crew.map((o) => o.cash)).toEqual([0, 0]);
    expect(w.quests['silo-logs']?.status).toBe('done');
  });

  it('pays credits to the lead, where credits are taken', () => {
    const c = withJob({
      objectives: [{ kind: 'clear', site: 'the-heap', text: 'x' }],
      reward: { credits: 250 },
    });
    const w = crew(c);
    w.quests['odd-job'] = { status: 'ready', step: 1, acceptedDay: 1 };
    expect(handInJob(c, w, rng(), 'odd-job')).toBeNull();
    expect(w.crew.map((o) => o.cash)).toEqual([250, 0]);
    expect(w.log).toContain(
      'Sergeant Imani Cole pays for Odd job: 10 bullets, 5 scrap, $250 in credits.',
    );
  });

  it('goes on to the next step after a fetch in the middle', () => {
    const c = withJob({
      objectives: [
        { kind: 'fetch', site: 'the-heap', item: 'a valve', text: 'x', back: 'y' },
        { kind: 'clear', site: 'the-heap', text: 'Clear it out.' },
      ],
    });
    const w = crew(c);
    takeJob(c, w, rng(), 'odd-job');
    w.stash.cargo = [{ job: 'odd-job', item: 'a valve' }];
    expect(handInJob(c, w, rng(), 'odd-job')).toBeNull();
    expect(w.quests['odd-job']).toMatchObject({ status: 'active', step: 1 });
    expect(w.log.at(-1)).toBe('Odd job: Clear it out.');
    w.sites['the-heap'] = {
      epoch: 0,
      done: [],
      unlocked: [],
      spotted: [],
      cleared: true,
      net: emptyNet(),
    };
    syncJobs(c, w, rng());
    expect(w.quests['odd-job']?.status).toBe('ready');
  });
});

describe('Transit records (docs/rules-adaptation.md, Gate Nine)', () => {
  it('pays the file’s worth once and opens the codesmith for this game alone', () => {
    const w = crew();
    const gate = { ...w.position };
    expect(takeJob(ctx, w, rng(), 'transit-records')).toBeNull();
    expect(w.explored[w.map]).toContain('12,7');
    w.stash.paydata = ['saint-agnes', 'transit-hub', 'transit-hub'].map((site) => ({
      site,
      holder: 'b',
      value: 500,
    }));
    // Another site's file is only a sale.
    expect(sellPaydata(ctx, w, 0, 'credits')).toBeNull();
    expect(w.quests['transit-records']?.status).toBe('active');
    expect(buyRemoteLink(ctx, w, 'scrap')).toContain('no codesmith');
    expect(handInJob(ctx, w, rng(), 'transit-records')).toBeNull();
    expect(w.crew.map((o) => o.cash)).toEqual([0, 1000]);
    expect(w.stash.paydata).toHaveLength(1);
    expect(w.log.slice(-3)).toEqual([
      'The crew sells paydata at Gate Nine for $500 in credits.',
      'Transit records: Contract complete. Gate Nine’s codesmith counter is open for remote link kits and programs.',
      'Next: see Dez Marchetti at Rustwater, The City Edge (14,12), about Razor Kane.',
    ]);
    const restored = parseWastesWorld(wastesWorldText(w));
    if (!restored) throw new Error('failed to reload');
    expect(restored.quests['transit-records']?.status).toBe('done');
    nth(restored.crew, 0).cash = priceHere(ctx, restored, ctx.networks.rules.remoteLinkCost);
    expect(buyRemoteLink(ctx, restored, 'credits')).toBeNull();
    expect(wastesHexInfo(ctx, restored, gate).lines).toContain('Codesmith');
    expect(wastesHexInfo(ctx, crew(), gate).lines).not.toContain('Codesmith');
  });

  it('finishes on a sale from the Hacking page too, but not for scrap or elsewhere', () => {
    const w = crew();
    takeJob(ctx, w, rng(), 'transit-records');
    const file = { site: 'transit-hub', holder: 'a', value: 500 };
    w.stash.paydata = [file, file];
    at(w, 'rustwater');
    expect(sellPaydata(ctx, w, 0, 'scrap')).toBeNull();
    expect(w.quests['transit-records']?.status).toBe('active');
    at(w, 'gate-nine');
    expect(sellPaydata(ctx, w, 0, 'credits')).toBeNull();
    expect(w.quests['transit-records']?.status).toBe('done');
  });

  it('pays only where it was asked for', () => {
    const c = withJob({
      giver: 'dez-marchetti',
      objectives: [{ kind: 'fetch', site: 'transit-hub', item: null, text: 'x', back: 'y' }],
      reward: { fileValue: true },
    });
    const w = crew(c);
    w.quests['odd-job'] = { status: 'active', step: 0, acceptedDay: 1 };
    w.stash.paydata = [{ site: 'transit-hub', holder: 'a', value: 500 }];
    expect(sellPaydata(c, w, 0, 'credits')).toBeNull();
    expect(w.quests['odd-job']?.status).toBe('active');
  });
});
