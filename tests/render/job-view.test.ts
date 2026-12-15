import { describe, expect, it } from 'vitest';
import { jobOf } from '../../src/game/cwn/jobs/content.ts';
import { dropWarning, jobJournal, jobNote, jobPay, jobTargets } from '../../src/render/job-view.ts';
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
