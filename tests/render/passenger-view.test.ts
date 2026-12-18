import { describe, expect, it } from 'vitest';
import { takeJob } from '../../src/game/cwn/jobs/board.ts';
import { crewRows } from '../../src/render/campaign-view.ts';
import { dropWarning, jobNote, jobTargets } from '../../src/render/job-view.ts';
import { captiveNotes, makeRoomLabel, passengerNote } from '../../src/render/passenger-view.ts';
import { nth } from '../game/cwn/combat/helpers.ts';
import { at, done } from '../game/cwn/jobs/helpers.ts';
import { CORP, withGuard } from '../game/cwn/wastes/guard-helpers.ts';
import { ctx } from '../game/cwn/wastes/helpers.ts';
import { crewOf, rng, withCaptive } from '../game/cwn/wastes/passenger-helpers.ts';

const ID = 'escort-midwife';
const riding = () => {
  const w = at(done(crewOf(1), 'job-razor'), 'sawtooth-market');
  takeJob(ctx, w, rng(), ID);
  return withCaptive(at(w, 'gate-nine'));
};

describe('the crew panel’s passengers', () => {
  it('says how hurt each is, where they are bound, and what putting them off costs', () => {
    const w = riding();
    nth(w.passengers, 0).hp = 2;
    expect(w.passengers.map((p) => passengerNote(ctx, p))).toEqual([
      {
        id: `escort-${ID}`,
        name: 'Amparo Reyes',
        hp: 2,
        maxHp: 5,
        bound: 'Escorted to Cul-de-Sac Seven · The Dead Suburbs (8,7)',
        warning: 'Put them off, and fail A Midwife for the Cul-de-Sac for good',
      },
      {
        id: 'captive-water-hauler',
        name: 'Captured water hauler',
        hp: 5,
        maxHp: 5,
        bound: 'Rescued, bound for Sawtooth Market · The City Edge (20,4)',
        warning: 'Leave them here',
      },
    ]);
    expect(dropWarning(w, ID)).toBe('Abandon it, and put Amparo Reyes off');
  });
});

describe('a guard on the crew panel', () => {
  it('has a job and a wage in place of somewhere to go', () => {
    const w = withGuard(crewOf(1), 'Ash Vega', { hp: 3, type: CORP });
    expect(w.passengers.map((p) => passengerNote(ctx, p))).toEqual([
      {
        id: 'Ash Vega',
        name: 'Ash Vega',
        hp: 3,
        maxHp: 10,
        bound: 'Corp guard, $100 a day',
        warning: 'Dismiss them, with nothing back for today’s wage',
      },
    ]);
    expect(crewRows(ctx, w).at(-1)?.line).toBe(
      'Ash Vega, guard · 3/10 HP · Corp guard · $100 a day',
    );
    expect(captiveNotes(ctx, w)).toEqual([]);
  });

  it('is dismissed, not put off, to make room for a freed captive', () => {
    const w = withCaptive(withGuard(crewOf(1), 'g'));
    expect(w.passengers.map(makeRoomLabel)).toEqual([
      'Dismiss to make room',
      'Put off to make room',
    ]);
  });
});

describe('captives in the journal and on the map', () => {
  it('lists their pay, their home, and a course to it from elsewhere on its map', () => {
    const w = riding();
    const note = {
      id: 'captive-water-hauler',
      name: 'Captured water hauler',
      text: 'Bring them home for 60 bullets, 10 scrap, and 1 XP each.',
      where: 'Sawtooth Market · The City Edge (20,4)',
    };
    expect(captiveNotes(ctx, w)).toEqual([{ ...note, course: { col: 20, row: 4 } }]);
    expect(jobTargets(ctx, w)).toEqual(new Map([['20,4', 'Captured water hauler']]));
    expect(captiveNotes(ctx, at(w, 'sawtooth-market'))).toEqual([{ ...note, course: null }]);
    expect(captiveNotes(ctx, at(w, 'cul-de-sac-seven'))).toEqual([{ ...note, course: null }]);
    expect(jobTargets(ctx, w)).toEqual(new Map([['8,7', 'A Midwife for the Cul-de-Sac']]));
  });

  it('gives a job under way its course too', () => {
    const w = riding();
    expect(jobNote(ctx, w, ID)?.course).toBeNull();
    at(w, 'the-galleria');
    expect(jobNote(ctx, w, ID)?.course).toEqual({ col: 8, row: 7 });
  });
});
