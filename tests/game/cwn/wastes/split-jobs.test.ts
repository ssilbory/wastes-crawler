import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { award } from '../../../../src/game/cwn/crawl/ladder.ts';
import { cannotHandIn, dropJob, handInJob, takeJob } from '../../../../src/game/cwn/jobs/board.ts';
import { findJobItems, syncJobs } from '../../../../src/game/cwn/jobs/progress.ts';
import { takeFreed } from '../../../../src/game/cwn/wastes/captives.ts';
import { beginFight, endFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { leaveRig, rejoinRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { putOff } from '../../../../src/game/cwn/wastes/parting.ts';
import { joinProblem } from '../../../../src/game/cwn/wastes/recruit.ts';
import { stockSeats } from '../../../../src/game/cwn/wastes/rig-design.ts';
import { at, crew, done, rng } from '../jobs/helpers.ts';
import { ctx, operator } from './helpers.ts';
import { crewOf, lineHolding, meetHolders, withCaptive } from './passenger-helpers.ts';
import { away } from './split-helpers.ts';

/** The party on foot with these at the rig, which is parked where the crew stands. */
function leave(w: WastesWorld, stay: string[] = []): WastesWorld {
  expect(leaveRig(ctx, w, { stay })).toBeNull();
  return w;
}

describe('jobs for a party on foot', () => {
  it('pay the party, and only those there learn from them', () => {
    const w = leave(at(done(crew(), 'job-razor'), 'sawtooth-market'), ['b']);
    expect(takeJob(ctx, w, rng(), 'heap-regulator')).toBeNull();
    away(w).finds.cargo = [{ job: 'heap-regulator', item: 'a pump regulator' }];
    const { bullets } = away(w);
    expect(handInJob(ctx, w, rng(), 'heap-regulator')).toBeNull();
    expect([away(w).bullets, away(w).finds.scrap, away(w).finds.cargo]).toEqual([
      bullets + 100,
      20,
      [],
    ]);
    const before = w.crew.map((o) => o.xp);
    award(ctx, w, 1, rng(), 'a walk');
    expect(w.crew.map((o, i) => o.xp - (before[i] ?? 0))).toEqual([1, 0]);
    expect(w.log.at(-1)).toBe('The party earns 1 experience for a walk.');
  });

  it('hand in freight only with the rig there', () => {
    const w = at(done(crew(), 'job-razor'), 'rustwater');
    leave(w);
    expect(takeJob(ctx, w, rng(), 'cargo-suburbs')).toBeNull();
    expect(away(w).finds.cargo).toHaveLength(1);
    at(w, 'cul-de-sac-seven');
    syncJobs(ctx, w, rng());
    expect(w.quests['cargo-suburbs']?.status).toBe('active');
    expect(cannotHandIn(ctx, w, 'cargo-suburbs')).toMatch(/^the rig is parked at/);
    at(w, 'rustwater');
    expect(rejoinRig(ctx, w, rng())).toBeNull();
    at(w, 'cul-de-sac-seven');
    syncJobs(ctx, w, rng());
    expect(handInJob(ctx, w, rng(), 'cargo-suburbs')).toBeNull();
    expect(w.quests['cargo-suburbs']?.status).toBe('done');
  });

  it('are not done once the freight is lost, but can be taken again', () => {
    const w = at(done(crew(), 'job-razor'), 'rustwater');
    takeJob(ctx, w, rng(), 'cargo-suburbs');
    w.stash.cargo = [];
    at(w, 'cul-de-sac-seven');
    syncJobs(ctx, w, rng());
    expect(cannotHandIn(ctx, w, 'cargo-suburbs')).toBe('Water Filters East isn’t finished');
    expect(dropJob(ctx, w, 'cargo-suburbs')).toBeNull();
    expect(takeJob(ctx, at(w, 'rustwater'), rng(), 'cargo-suburbs')).toBeNull();
    expect(w.stash.cargo).toHaveLength(1);
  });

  it('turn up what they send for once, for the party to carry', () => {
    const w = leave(at(crew(), 'sawtooth-market'), ['b']);
    takeJob(ctx, w, rng(), 'heap-regulator');
    findJobItems(ctx, w, 'the-silo');
    expect(away(w).finds.cargo).toEqual([]);
    findJobItems(ctx, w, 'the-heap');
    findJobItems(ctx, w, 'the-heap');
    expect(away(w).finds.cargo).toEqual([{ job: 'heap-regulator', item: 'a pump regulator' }]);
    expect(w.stash.cargo).toEqual([]);
  });

  it('take no one along without the rig', () => {
    const w = leave(at(done(crew(), 'job-razor'), 'sawtooth-market'));
    expect(takeJob(ctx, w, rng(), 'escort-midwife')).toBe(
      'the rig is parked here: get back in first',
    );
  });
});

describe('captives and the parked rig', () => {
  const win = (w: WastesWorld, group?: 'rig') => {
    meetHolders(w, 'water-hauler');
    if (group && w.encounter) w.encounter.group = group;
    const b = Object.assign(beginFight(ctx, w, rng()), { winner: 'party' });
    endFight(ctx, w, b, rng());
  };

  it('head for a seat in it when the party frees them, or go their own way', () => {
    const w = leave(crewOf(3), ['op2']);
    win(w);
    expect(w.passengers).toHaveLength(1);
    expect(w.log).toContain(
      'Captured water hauler is free and heads for the rig, to ride to Sawtooth Market.',
    );
    const full = leave(crewOf(stockSeats(ctx)), ['op2']);
    win(full);
    expect([full.passengers, full.freedCaptive]).toEqual([[], null]);
    expect(full.log).toContain(
      'Captured water hauler is free, but the rig has no seat for them: they go their own way.',
    );
  });

  it('ride, or wait for a seat, when those at the rig free them', () => {
    const w = leave(crewOf(3), ['op2']);
    win(w, 'rig');
    expect(w.log.join()).toContain('Captured water hauler is free and rides with the crew');
    const full = leave(crewOf(stockSeats(ctx)), ['op2']);
    win(full, 'rig');
    expect(full.freedCaptive).toBe('water-hauler');
    expect(takeFreed(ctx, full, rng())).toMatch(/^the rig is parked/);
  });

  it('get home only with the rig', () => {
    const w = withCaptive(at(crewOf(3), 'sawtooth-market'));
    leave(w);
    expect(putOff(ctx, w, 'captive-water-hauler')).toBe(
      'the rig is parked here: get back in first',
    );
    const { map, entry, line } = lineHolding('water-hauler');
    Object.assign(w, { map });
    w.encounter = { entry, count: 1, hostile: true, scouted: false, caught: false };
    expect(line.captive).toBe('water-hauler');
    // The party fights without those waiting at the rig.
    const b = Object.assign(beginFight(ctx, w, rng()), { winner: 'party' });
    expect(b.combatants.some((c) => c.kind === 'passenger')).toBe(false);
    endFight(ctx, w, b, rng());
    expect(w.passengers).toMatchObject([{ hp: 5 }]);
    expect(rejoinRig(ctx, w, rng())).toBeNull();
    expect(w.passengers).toEqual([]);
    expect(w.log.join()).toContain('Captured water hauler is home safe');
  });
});

describe('a recruit', () => {
  it('joins only with the rig there', () => {
    const w = leave(at(crewOf(2), 'sawtooth-market'));
    expect(joinProblem(ctx, w, operator('new'))).toBe('the rig is parked here: get back in first');
  });
});
