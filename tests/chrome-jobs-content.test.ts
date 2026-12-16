import { describe, expect, it } from 'vitest';
import {
  loadCrawl,
  loadCwnSrd,
  loadJobs,
  loadLadder,
  loadNetworks,
  loadWastes,
  SHIPPED_JOBS,
} from '../src/data/cwn.ts';
import { jobProblems, type JobWorld } from '../src/data/jobs-check.ts';
import {
  JobsContentSchema,
  JobSchema,
  type Job,
  type JobObjective,
  type JobReward,
} from '../src/data/schemas/cwn/index.ts';

const world: JobWorld = {
  wastes: loadWastes(),
  crawl: loadCrawl(),
  networks: loadNetworks(),
  ladder: loadLadder(),
  npcs: loadCwnSrd().npcs,
};
const jobs = loadJobs();
const magicGiver = { id: 'agathe', name: 'Agathe', site: 'last-haven', text: 'x' };

const job = (
  objectives: JobObjective[],
  reward: Partial<JobReward> = {},
  over: Partial<Job> = {},
): Job => ({
  id: 'odd',
  name: 'Odd',
  giver: 'imani-cole',
  summary: 'x',
  prerequisites: { quests: [], minLevel: 1 },
  objectives,
  reward: { bullets: 1, scrap: 0, credits: 0, xp: 0, ...reward },
  completion: 'x',
  ...over,
});
const problems = (...more: Job[]) =>
  jobProblems(world, { givers: [...jobs.givers, magicGiver], jobs: [...jobs.jobs, ...more] });
const kill: JobObjective = { kind: 'kill', rung: 'razor', text: 'x' };
const clear = (site: string): JobObjective => ({ kind: 'clear', site, text: 'x' });
const deliver = (to: string): JobObjective => ({ kind: 'deliver', item: 'x', to, text: 'x' });
const fetch = (site: string, item: string | null): JobObjective => ({
  kind: 'fetch',
  site,
  item,
  text: 'x',
  back: 'x',
});

describe('the shipped jobs', () => {
  it('parse to exactly what ships, and hold together', () => {
    expect(JobsContentSchema.parse(SHIPPED_JOBS)).toStrictEqual(SHIPPED_JOBS);
    expect(jobProblems(world, jobs)).toEqual([]);
  });

  it('hunt each boss in ladder order, from a giver on its map', () => {
    const hunts = jobs.jobs.flatMap((j) =>
      j.objectives.flatMap((o) => (o.kind === 'kill' ? [{ j, rung: o.rung }] : [])),
    );
    const rungs = [...world.ladder.rungs, ...world.ladder.magic.rungs];
    expect(hunts.map((h) => h.rung)).toEqual(rungs.map((r) => r.id));
    expect(hunts.map((h) => h.j.prerequisites.quests)).toEqual([
      ['transit-records'],
      ['job-razor'],
      ['job-dogfather'],
      ['job-halvorsen'],
      ['job-rattlesnake'],
      [],
      ['job-vr-drone'],
      ['job-spirit-caller'],
      ['job-orc-warboss'],
      ['job-vr-overseer'],
      ['job-troll-brute'],
    ]);
    const mapOf = (match: (s: { id: string; crawl?: string | undefined }) => boolean) =>
      world.wastes.maps.find((m) => m.sites.some(match))?.id;
    for (const { j, rung } of hunts) {
      const giver = jobs.givers.find((g) => g.id === j.giver);
      const site = rungs.find((r) => r.id === rung)?.site;
      expect(mapOf((s) => s.id === giver?.site)).toBe(mapOf((s) => s.crawl === site));
      expect(j.reward.atOnce).toBe(true);
    }
  });
});

describe('a job’s schema', () => {
  it('takes no deadline, which jobs never act on', () => {
    const plain = job([kill]);
    expect(JobSchema.safeParse(plain).success).toBe(true);
    const late = JobSchema.safeParse({ ...plain, deadlineDays: 5 });
    expect(late.error?.issues.map((i) => i.message)).toEqual(['Unrecognized key: "deadlineDays"']);
  });
});

describe('the jobs check', () => {
  it('flags givers with no settlement, and ids used twice', () => {
    const [cole] = jobs.givers;
    const [transit] = jobs.jobs;
    if (!cole || !transit) throw new Error('missing content');
    expect(
      jobProblems(world, {
        givers: [...jobs.givers, cole, { ...cole, id: 'lost', site: 'the-heap-site' }],
        jobs: [...jobs.jobs, transit],
      }),
    ).toEqual([
      'givers/imani-cole: the id is taken',
      'givers/lost: unknown settlement the-heap-site',
      'jobs/transit-records: the id is taken',
    ]);
  });

  it('flags broken links between jobs, and across the worlds', () => {
    expect(problems(job([kill], {}, { giver: 'ghost' }))).toEqual([
      'jobs/odd: unknown giver ghost',
    ]);
    expect(
      problems(
        job([kill], {}, { prerequisites: { quests: ['odd'], minLevel: 1 }, payer: 'agathe' }),
      ),
    ).toEqual(['jobs/odd: needs itself', 'jobs/odd: its payer is in the other world']);
    expect(
      problems(
        job(
          [clear('charnel-mall')],
          {},
          { giver: 'agathe', prerequisites: { quests: ['transit-records'], minLevel: 1 } },
        ),
      ),
    ).toEqual(['jobs/odd: unknown prerequisite transit-records']);
  });

  it('flags steps with no target the crew can reach', () => {
    expect(
      problems(
        job([
          { ...kill, rung: 'nobody' },
          clear('charnel-mall'),
          fetch('the-heap', null),
          fetch('chop-shop', 'a key'),
          fetch('chop-shop', null),
          deliver('the-heap-site'),
          deliver('last-haven'),
          deliver('gate-nine'),
          deliver('rustwater'),
          fetch('the-heap', 'a key'),
        ]),
      ),
    ).toEqual([
      'jobs/odd: step 1: unknown rung nobody',
      'jobs/odd: step 2: charnel-mall is no crawl site in its world',
      'jobs/odd: step 3: the-heap has no network',
      'jobs/odd: step 4: chop-shop never restocks, so what the job wants could run out',
      'jobs/odd: step 5: chop-shop never restocks, so what the job wants could run out',
      'jobs/odd: step 6: the-heap-site is no settlement in its world',
      'jobs/odd: step 7: last-haven is no settlement in its world',
      'jobs/odd: step 8: the cargo is already there',
    ]);
  });

  it('flags an escort that can’t set out, or that another job waits on', () => {
    const escort = (to: string, npc = 'gang-member'): JobObjective => ({
      kind: 'escort',
      name: 'Pat',
      npc,
      to,
      text: 'x',
    });
    const wrong = (o: JobObjective) => problems(job([o]));
    expect(wrong(escort('rustwater'))).toEqual([]);
    expect(wrong(escort('the-galleria'))).toEqual([]);
    expect(wrong(escort('rustwater', 'nobody'))).toEqual(['jobs/odd: step 1: unknown npc nobody']);
    for (const to of ['the-heap-site', 'last-haven'])
      expect(wrong(escort(to))).toEqual([`jobs/odd: step 1: ${to} is no settlement in its world`]);
    expect(wrong(escort('gate-nine'))).toEqual(['jobs/odd: step 1: Pat is already there']);
    expect(wrong(escort('last-stop'))).toEqual([
      'jobs/odd: step 1: last-stop is farther than the next map',
    ]);
    expect(problems(job([kill, escort('rustwater')]))).toEqual([
      'jobs/odd: step 2: only the first step can be an escort',
    ]);
    expect(
      problems(job([kill], {}, { prerequisites: { quests: ['escort-midwife'], minLevel: 1 } })),
    ).toEqual(['jobs/odd: waits on escort-midwife, which can fail for good']);
  });

  it('gives the magical world’s jobs its own ladder', () => {
    const magic = job([kill], {}, { giver: 'agathe' });
    expect(problems(magic)).toEqual(['jobs/odd: step 1: unknown rung razor']);
    const [razor] = world.ladder.rungs;
    if (!razor) throw new Error('missing content');
    const climbed = {
      ...world,
      ladder: { ...world.ladder, magic: { ...world.ladder.magic, rungs: [razor] } },
    };
    expect(jobProblems(climbed, { givers: [magicGiver], jobs: [magic] })).toEqual([]);
  });

  it('flags pay a job can’t give', () => {
    const pay = (o: JobObjective, reward: Partial<JobReward>, giver = 'imani-cole') =>
      problems(job([o], reward, { giver }));
    expect(pay(kill, { xp: 1 })).toEqual(['jobs/odd: the ladder already pays its experience']);
    expect(pay(deliver('gate-nine'), { credits: 5 }, 'dez-marchetti')).toEqual([
      'jobs/odd: its payer takes no credits',
    ]);
    const atOnce = 'jobs/odd: only a kill pays at once, in bullets and scrap';
    expect(pay(clear('the-heap'), { atOnce: true })).toEqual([atOnce]);
    expect(pay(kill, { atOnce: true, credits: 5 })).toEqual([atOnce]);
    expect(pay(kill, { atOnce: true, unlock: 'codesmith' })).toEqual([atOnce]);
    const worth = 'jobs/odd: a datafile’s worth is the whole pay for fetching it';
    expect(pay(kill, { fileValue: true, bullets: 0 })).toEqual([worth]);
    expect(pay(fetch('the-heap', 'a key'), { fileValue: true, bullets: 0 })).toEqual([worth]);
    expect(pay(fetch('transit-hub', null), { fileValue: true })).toEqual([worth]);
    expect(pay(fetch('transit-hub', null), { fileValue: true, bullets: 0 })).toEqual([]);
  });
});
