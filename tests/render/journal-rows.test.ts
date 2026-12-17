import { describe, expect, it } from 'vitest';
import { contractRows, foeRows, leadRows } from '../../src/render/journal-rows.ts';
import { at, crew, done } from '../game/cwn/jobs/helpers.ts';
import { ctx } from '../game/cwn/wastes/helpers.ts';
import { crewOf, withCaptive } from '../game/cwn/wastes/passenger-helpers.ts';

const active = { status: 'active' as const, step: 0, acceptedDay: 1 };

describe('the Contracts window’s rows', () => {
  it('list the captives aboard first, then the jobs, each with its hex and its status', () => {
    const w = withCaptive(crewOf(2));
    w.quests['transit-records'] = { ...active };
    done(w, 'job-razor');
    const [captive, job, paid] = contractRows(ctx, w);
    expect(captive).toMatchObject({
      name: 'Captured water hauler',
      line: 'Captured water hauler · Rescued',
      drops: null,
    });
    expect(captive?.course).not.toBeNull();
    expect(job).toMatchObject({ key: 'transit-records', line: 'Transit records · In progress' });
    expect(job?.drops?.job).toBe('transit-records');
    expect(paid).toMatchObject({ line: 'Razor Kane · Completed', drops: null });
  });
});

describe('the Leads window’s rows', () => {
  it('name the next boss and where to find it', () => {
    const rows = leadRows(ctx, crew());
    const hunt = rows.find((r) => r.key === 'hunt');
    expect(hunt?.line).toMatch(/^Razor Kane · at /);
    expect(hunt?.text[0]).toMatch(/^At .+, The City Edge\.$/);
    expect(rows.map((r) => r.key)).toContain('transit-records');
  });

  it('keep a done job that opened the way, and what the beaten bosses knew', () => {
    const w = at(crew(), 'gate-nine');
    w.ladder.beaten = ctx.ladder.rungs.map((r) => r.id);
    const opener = ctx.jobs.jobs.find((j) => j.reward.unlock);
    done(w, opener?.id ?? '', 'transit-records');
    const rows = leadRows(ctx, w);
    expect(rows.find((r) => r.key === 'hunt')?.line).toBe('The hunt · over');
    const keys = rows.filter((r) => r.line.endsWith('Completed')).map((r) => r.key);
    expect(keys).toEqual([opener?.id]);
    const core = ctx.ladder.rungs.find((r) => !r.boss);
    expect(rows.find((r) => r.key === `intel-${core?.id}`)).toMatchObject({
      name: core?.coreName,
      text: [core?.intel],
    });
    expect(rows.find((r) => r.key === 'intel-razor')?.name).toBe('Razor Kane');
  });
});

describe('the Known foes window’s rows', () => {
  it('count each kind, with its numbers once beaten', () => {
    const w = crew();
    w.foes['machine:feral-roach'] = { met: 1, beaten: 0 };
    w.foes['npc:gang-member'] = { met: 3, beaten: 2 };
    const [roach, ganger] = foeRows(ctx, w);
    expect(roach).toMatchObject({
      line: 'Feral Roach · met 1, beaten 0',
      text: ['Met 1 time, beaten 0', 'Beat one to learn its numbers.'],
    });
    expect(ganger?.text[0]).toBe('Met 3 times, beaten 2');
    expect(ganger?.text[1]).toMatch(/^HP 5/);
  });
});
