import { describe, expect, it } from 'vitest';
import { dropJob, handInJob, takeJob } from '../../../../src/game/cwn/jobs/board.ts';
import { cannotTake } from '../../../../src/game/cwn/jobs/open.ts';
import { jobOf } from '../../../../src/game/cwn/jobs/content.ts';
import { dropLostJobs, syncJobs } from '../../../../src/game/cwn/jobs/progress.ts';
import { parseWastesWorld, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import { stockSeats } from '../../../../src/game/cwn/wastes/rig-design.ts';
import { ctx } from '../wastes/helpers.ts';
import { crewOf } from '../wastes/passenger-helpers.ts';
import { at, done, rng } from './helpers.ts';

const ID = 'escort-midwife';
const job = jobOf(ctx.jobs, ID);
const ready = (n = 2) => at(done(crewOf(n), 'job-razor'), 'sawtooth-market');

describe('an escort job (Sam’s call, Chrome Wastes: Jobs)', () => {
  it('puts someone in the rig and charts where they are bound', () => {
    const w = ready();
    expect(takeJob(ctx, w, rng(), ID)).toBeNull();
    expect(w.passengers).toMatchObject([
      { id: `escort-${ID}`, kind: 'escort', source: ID, name: 'Amparo Reyes', hp: 5 },
    ]);
    expect(w.explored['dead-suburbs']).toEqual(['8,7']);
    expect(parseWastesWorld(wastesWorldText(w))).toEqual(w);
  });

  it('needs a seat for them, after everything else it needs', () => {
    const w = ready(stockSeats(ctx));
    expect(cannotTake(ctx, w, job)).toBe('Make room in the rig for Amparo Reyes.');
    expect(takeJob(ctx, w, rng(), ID)).toBe('Make room in the rig for Amparo Reyes.');
    expect([w.quests[ID], w.passengers]).toEqual([undefined, []]);
    // Cargo takes no seat.
    expect(cannotTake(ctx, w, jobOf(ctx.jobs, 'cargo-suburbs'))).toBeNull();
    w.quests = {};
    expect(cannotTake(ctx, w, job)).toBe('First: Razor Kane.');
  });

  it('is done once they reach their settlement, and pays there', () => {
    const w = ready();
    takeJob(ctx, w, rng(), ID);
    at(w, 'the-galleria');
    syncJobs(ctx, w, rng());
    expect(w.passengers).toHaveLength(1);
    at(w, 'cul-de-sac-seven');
    syncJobs(ctx, w, rng());
    expect(w.passengers).toEqual([]);
    expect(w.quests[ID]?.status).toBe('ready');
    const { bullets } = w.stash;
    expect(handInJob(ctx, w, rng(), ID)).toBeNull();
    expect(w.stash.bullets).toBe(bullets + 200);
  });

  it('sends them away when abandoned, and can be taken again', () => {
    const w = ready();
    takeJob(ctx, w, rng(), ID);
    expect(dropJob(ctx, w, ID)).toBeNull();
    expect(w.passengers).toEqual([]);
    expect(w.quests[ID]).not.toHaveProperty('lost');
    expect(takeJob(ctx, w, rng(), ID)).toBeNull();
    expect(w.passengers).toHaveLength(1);
  });

  it('leaves with a job the content no longer has', () => {
    const w = ready();
    takeJob(ctx, w, rng(), ID);
    const jobs = { ...ctx.jobs, jobs: ctx.jobs.jobs.filter((j) => j.id !== ID) };
    dropLostJobs({ ...ctx, jobs }, w);
    expect(w.passengers).toEqual([]);
  });
});
