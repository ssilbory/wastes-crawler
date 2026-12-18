import { describe, expect, it } from 'vitest';
import type { Job, WastesWorld } from '../../src/data/schemas/cwn/index.ts';
import { jobOf } from '../../src/game/cwn/jobs/content.ts';
import { jobBoard } from '../../src/game/cwn/jobs/board.ts';
import {
  dropWarning,
  jobJournal,
  jobNote,
  jobPay,
  jobTargets,
  lockedLast,
  lockReason,
} from '../../src/render/job-view.ts';
import { leaveRig } from '../../src/game/cwn/wastes/leave.ts';
import { wastesCells } from '../../src/render/wastes-view.ts';
import { at, crew, done, withJob } from '../game/cwn/jobs/helpers.ts';
import { ctx } from '../game/cwn/wastes/helpers.ts';

const active = { status: 'active' as const, step: 0, acceptedDay: 1 };

describe('what a job pays', () => {
  it('names each part, and when it comes at once', () => {
    const pay = (id: string, c = ctx) => jobPay(jobOf(c.jobs, id));
    expect(pay('transit-records')).toBe('the datafile’s full worth in credits');
    expect(pay('job-razor')).toBe('400 bullets, 60 scrap, paid the moment it’s done');
    expect(pay('heap-regulator')).toBe('100 bullets, 20 scrap, 1 XP each');
    const credits = withJob({ reward: { bullets: 0, scrap: 0, credits: 250 } });
    expect(pay('odd-job', credits)).toBe('$250 in credits');
  });
});

describe('why a job is locked', () => {
  const why = (w: WastesWorld, id: string, c = ctx) => lockReason(c, w, jobOf(c.jobs, id));
  const IMANI = 'Sergeant Imani Cole at Gate Nine, The City Edge.';

  it('has nothing to say of a job open, taken, or done', () => {
    const w = crew();
    expect(why(w, 'transit-records')).toBeNull();
    w.quests['job-dogfather'] = { ...active };
    expect(why(w, 'job-dogfather')).toBeNull();
    expect(why(done(w, 'transit-records'), 'transit-records')).toBeNull();
  });

  it('sends the crew to the job it waits on, named once', () => {
    expect(why(crew(), 'job-razor')).toBe(`Locked until Transit records is done. See ${IMANI}`);
    const w = done(crew(), 'transit-records', 'job-razor');
    w.quests['job-dogfather'] = { status: 'failed', step: 0, acceptedDay: 1 };
    expect(why(w, 'job-halvorsen')).toBe(
      'Locked until The Dogfather is done. See June Abara at Cul-de-Sac Seven, The Dead Suburbs.',
    );
  });

  it('walks back several jobs to the nearest the crew can start', () => {
    expect(why(crew(), 'job-halvorsen')).toBe(
      `Locked until The Dogfather is done. Start with Transit records: see ${IMANI}`,
    );
    expect(why(crew(), 'cargo-deep')).toBe(
      `Locked until Chief Halvorsen is done. Start with Transit records: see ${IMANI}`,
    );
    expect(why(done(crew(), 'transit-records'), 'cargo-deep')).toBe(
      'Locked until Chief Halvorsen is done. Start with Razor Kane: see Dez Marchetti at Rustwater, The City Edge.',
    );
  });

  it('says when the job to finish first is under way', () => {
    const w = crew();
    w.quests['transit-records'] = { ...active };
    expect(why(w, 'job-razor')).toBe('Locked until Transit records is done. It’s under way.');
    expect(why(w, 'job-halvorsen')).toBe(
      'Locked until The Dogfather is done. Transit records is under way.',
    );
  });

  it('works for the magical world’s jobs', () => {
    expect(why(crew(), 'job-orc-warboss')).toBe(
      'Locked until Sister Marrow is done. Start with The Doorman: see Ines Calloway at Last Haven, The Blighted Edge.',
    );
  });

  it('names every job it waits on, and the nearest open one behind any of them', () => {
    const c = withJob({ prerequisites: { quests: ['job-razor', 'silo-logs'], minLevel: 1 } });
    expect(why(crew(c), 'odd-job', c)).toMatch(
      /^Locked until Razor Kane and What the Silo Heard are done\. Start with What the Silo Heard: see Captain Ruth Solberg at Last Stop, /,
    );
  });

  it('gives the level a job needs, or the one behind it', () => {
    const c = withJob({ prerequisites: { quests: [], minLevel: 3 } });
    const waits = (id: string, on: string): Job => ({
      ...jobOf(c.jobs, 'odd-job'),
      id,
      name: id,
      prerequisites: { quests: [on], minLevel: 1 },
    });
    c.jobs.jobs.push(waits('Second', 'odd-job'), waits('Third', 'Second'));
    expect(why(crew(c), 'odd-job', c)).toBe('Needs a crew of level 3.');
    expect(why(crew(c), 'Second', c)).toBe(
      'Locked until Odd job is done. It needs a crew of level 3.',
    );
    expect(why(crew(c), 'Third', c)).toBe(
      'Locked until Second is done. Odd job needs a crew of level 3.',
    );
  });

  it('gives the seat or the rig an escort needs, or the one behind it', () => {
    const waits = (id: string, on: string): Job => ({
      ...jobOf(ctx.jobs, 'transit-records'),
      id,
      name: id,
      prerequisites: { quests: [on], minLevel: 1 },
    });
    const c = {
      ...ctx,
      jobs: {
        ...ctx.jobs,
        jobs: [...ctx.jobs.jobs, waits('Second', 'escort-midwife'), waits('Third', 'Second')],
      },
    };
    const w = at(done(crew(c), 'transit-records', 'job-razor'), 'sawtooth-market');
    expect(why(w, 'escort-midwife', c)).toBeNull();
    expect(leaveRig(c, w, { stay: [] })).toBeNull();
    const parked = 'The rig is parked here: get back in first.';
    const locked = (on: string) => `Locked until ${on} is done.`;
    expect(why(w, 'escort-midwife', c)).toBe(parked);
    expect(why(w, 'Second', c)).toBe(`${locked('A Midwife for the Cul-de-Sac')} ${parked}`);
    expect(why(w, 'Third', c)).toBe(
      `${locked('Second')} Start with A Midwife for the Cul-de-Sac. ${parked}`,
    );
  });

  it('never sends the crew after a boss already beaten', () => {
    const w = crew();
    w.ladder.beaten = ['razor'];
    expect(why(w, 'job-dogfather')).toBeNull();
    expect(why(w, 'job-halvorsen')).toBe(
      'Locked until The Dogfather is done. See June Abara at Cul-de-Sac Seven, The Dead Suburbs.',
    );
    w.ladder.beaten = ['vr-drone', 'spirit-caller'];
    expect(why(w, 'job-vr-overseer')).toBe(
      'Locked until Warboss Harrok is done. See Nan Oakes at Gristmill, The Hollow Reach.',
    );
  });

  it('lists the locked jobs on a board last', () => {
    const names = (w: WastesWorld) =>
      lockedLast(ctx, w, jobBoard(ctx, w, 'june-abara')).map((j) => j.name);
    expect(names(crew())).toEqual([
      'Quiet at Saint Agnes',
      'The Dogfather',
      "The Dogfather's Bookkeeper",
    ]);
    expect(names(done(crew(), 'transit-records', 'job-razor'))).toEqual([
      'The Dogfather',
      'Quiet at Saint Agnes',
      "The Dogfather's Bookkeeper",
    ]);
  });
});

describe('the job journal', () => {
  it('tells each stage of a job', () => {
    const w = crew();
    expect(jobNote(ctx, w, 'transit-records')).toBeNull();
    w.quests['transit-records'] = { ...active };
    expect(jobNote(ctx, w, 'transit-records')).toMatchObject({
      status: 'In progress',
      where: 'Old Transit Hub · The City Edge (12,7)',
    });
    w.stash.paydata = [{ site: 'transit-hub', value: 500 }];
    expect(jobNote(ctx, w, 'transit-records')).toMatchObject({
      status: 'Ready to deliver',
      text: 'Return the transit datafile to Gate Nine.',
      where: 'Gate Nine · The City Edge (2,12)',
    });
    w.quests['saint-agnes-clear'] = { status: 'ready', step: 1, acceptedDay: 1 };
    expect(jobNote(ctx, w, 'saint-agnes-clear')).toMatchObject({
      status: 'Done: collect the pay',
      text: 'June Abara has the pay.',
      where: 'Cul-de-Sac Seven · The Dead Suburbs (8,7)',
    });
    done(w, 'transit-records');
    expect(jobNote(ctx, w, 'transit-records')).toMatchObject({ status: 'Completed', where: null });
  });

  it('lists jobs under way before those done, and none given up', () => {
    const w = done(crew(), 'transit-records');
    w.quests['job-razor'] = { ...active };
    w.quests['heap-regulator'] = { status: 'failed', step: 0, acceptedDay: 1 };
    expect(jobJournal(ctx, w).map((n) => n.name)).toEqual(['Razor Kane', 'Transit records']);
  });

  it('says what giving a job up loses: its pay once earned, or its cargo', () => {
    const w = crew();
    w.quests = { 'cargo-suburbs': { ...active }, 'saint-agnes-clear': { ...active } };
    w.stash.cargo = [{ job: 'cargo-suburbs', item: 'filters' }];
    expect(dropWarning(w, 'saint-agnes-clear')).toBe('Abandon this job');
    expect(dropWarning(w, 'cargo-suburbs')).toBe('Abandon it, and its cargo');
    w.quests['saint-agnes-clear'] = { ...active, status: 'ready', step: 1 };
    expect(dropWarning(w, 'saint-agnes-clear')).toBe('Abandon it, and the pay it has earned');
  });
});

describe('jobs on the map', () => {
  it('marks the hexes they lead to on this map, two at one hex together', () => {
    const w = crew();
    expect(jobTargets(ctx, w)).toEqual(new Map());
    w.quests = {
      'transit-records': { ...active },
      'heap-regulator': { ...active },
      'saint-agnes-clear': { ...active },
    };
    w.stash.cargo = [{ job: 'heap-regulator', item: 'a pump regulator' }];
    expect(jobTargets(ctx, w)).toEqual(
      new Map([
        ['12,7', 'Transit records'],
        ['20,4', 'The Pump Regulator'],
      ]),
    );
    at(w, 'cul-de-sac-seven');
    w.quests['job-dogfather'] = { status: 'ready', step: 1, acceptedDay: 1 };
    w.quests['cargo-suburbs'] = { ...active };
    expect(jobTargets(ctx, w).get('8,7')).toBe('The Dogfather; Water Filters East');
  });

  it('labels a target’s cell with the job', () => {
    const w = crew();
    w.explored[w.map] = ['12,7', '2,12'];
    const cells = wastesCells(w, ctx.content, [], null, 18, new Map([['12,7', 'Transit records']]));
    const marked = cells.filter((c) => c.quest);
    expect(marked.map((c) => [c.site, c.questName, c.questLabel])).toEqual([
      ['Old Transit Hub', 'Transit records', 'Job'],
    ]);
    expect(marked[0]?.label).toBe('Old Transit Hub (12,7), Transit records');
  });
});
