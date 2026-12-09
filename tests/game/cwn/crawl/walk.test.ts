import { describe, expect, it } from 'vitest';
import { here, lockKey, stairsAt } from '../../../../src/game/cwn/crawl/levels.ts';
import {
  enterSite,
  leaveSite,
  stepCrew,
  takeStairs,
  turnCrew,
} from '../../../../src/game/cwn/crawl/walk.ts';
import { step } from '../../../../src/game/cwn/wastes/travel.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { nth } from '../combat/helpers.ts';
import { atSite, crawlCtx, lead } from './helpers.ts';

const inside = () => {
  const w = atSite();
  enterSite(crawlCtx, w);
  return w;
};
const crawl = (w: ReturnType<typeof atSite>) => w.crawl as NonNullable<typeof w.crawl>;

describe('going in and out of a crawl site', () => {
  it('enters from the rig at the first level’s stairs, facing an open way', () => {
    const w = atSite();
    w.position = { col: 2, row: 1 };
    expect(enterSite(crawlCtx, w)).toBe('there’s no crawl site here');
    w.position = { col: 3, row: 1 };
    expect(enterSite(crawlCtx, w)).toBeNull();
    expect(crawl(w)).toMatchObject({
      site: 'test-site',
      level: 0,
      at: { x: 0, y: 0 },
      facing: 'e',
      minutes: 0,
    });
    expect(crawl(w).seen['0']).toEqual(['0,0', '1,0', '2,0']);
    expect(w.log.at(-1)).toBe('The crew leaves the rig at the entrance and goes into Test Site.');
    expect(enterSite(crawlCtx, w)).toBe('the crew is already inside');
    expect(step(crawlCtx, w, { col: 2, row: 1 }, createRng('x'))).toBe('the crew is inside a site');
    const busy = atSite();
    busy.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(enterSite(crawlCtx, busy)).toBe('deal with the encounter first');
    busy.over = true;
    expect(enterSite(crawlCtx, busy)).toBe('the game is over');
  });

  it('resolves the last operator turning from infection while leaving', () => {
    const w = atSite([lead()]);
    enterSite(crawlCtx, w);
    crawl(w).minutes = crawlCtx.crawl.rules.minutesPerEighth;
    w.steps = 1;
    w.infected = ['a'];
    w.strain = { a: 100 };
    expect(leaveSite(crawlCtx, w)).toBeNull();
    expect(w).toMatchObject({ over: true, crawl: null, crew: [] });
    expect(w.log.at(-1)).toBe('The crew is lost in the wastes.');
  });

  it('leaves by the first stairs up, the time inside coming off the day', () => {
    const w = inside();
    crawl(w).minutes = 100;
    expect(leaveSite(crawlCtx, w)).toBeNull();
    expect([w.crawl, w.steps]).toEqual([null, 2]);
    expect(leaveSite(crawlCtx, w)).toBe('the crew isn’t in a site');
    const far = inside();
    stepCrew(crawlCtx, far, scriptedRng([]), 'right');
    expect(leaveSite(crawlCtx, far)).toBe('the way out is the first level’s stairs up');
    const below = inside();
    crawl(below).at = { x: 3, y: 1 };
    takeStairs(crawlCtx, below, scriptedRng([]));
    crawl(below).fight = null;
    expect(stairsAt(here(crawlCtx, below), crawl(below).at)).toBe('up');
    expect(leaveSite(crawlCtx, below)).toBe('the way out is the first level’s stairs up');
    expect(crawl(below).level).toBe(1);
  });
});

describe('walking a crawl site (2.2.3)', () => {
  it('turns for free and steps a minute a square, stopped by walls and locks', () => {
    const w = inside();
    expect(turnCrew(w, 'around')).toBeNull();
    expect(crawl(w).facing).toBe('w');
    expect(stepCrew(crawlCtx, w, scriptedRng([]), 'forward')).toBe('a wall blocks the way');
    turnCrew(w, 'around');
    expect(stepCrew(crawlCtx, w, scriptedRng([]), 'forward')).toBeNull();
    expect(stepCrew(crawlCtx, w, scriptedRng([]), 'forward')).toBeNull();
    expect(crawl(w)).toMatchObject({ at: { x: 2, y: 0 }, minutes: 2 });
    expect(stepCrew(crawlCtx, w, scriptedRng([]), 'forward')).toBe('the door is locked');
    here(crawlCtx, w).state.unlocked.push(lockKey(0, { x: 3, y: 0 }, 'w'));
    expect(stepCrew(crawlCtx, w, scriptedRng([2]), 'forward')).toBeNull();
    expect(crawl(w).fight).toMatchObject({ key: '0:3,0:foes', count: 2 });
    expect(stepCrew(crawlCtx, w, scriptedRng([]), 'back')).toBe('deal with the foes first');
    expect(turnCrew(w, 'left')).toBe('deal with the foes first');
    expect(turnCrew({ ...w, crawl: null }, 'left')).toBe('the crew isn’t in a site');
  });

  it('spots a trap ahead with Notice, or walks into it; a spotted one can’t be walked into', () => {
    const w = inside();
    stepCrew(crawlCtx, w, scriptedRng([]), 'forward');
    turnCrew(w, 'right');
    // Notice 1 + 2d6 against 8.
    expect(stepCrew(crawlCtx, w, scriptedRng([4, 3]), 'forward')).toBeNull();
    expect(crawl(w).at).toEqual({ x: 1, y: 0 });
    expect(w.log.at(-1)).toBe('The crew spots a tripwire shotgun ahead.');
    expect(stepCrew(crawlCtx, w, scriptedRng([]), 'forward')).toBe(
      'a tripwire shotgun is in the way: disarm it or go round',
    );
    const blind = inside();
    stepCrew(crawlCtx, blind, scriptedRng([]), 'right');
    // Missed (1 + 1 + 1), then the lead's Evasion save (20) halves 3d4 of 2s.
    expect(stepCrew(crawlCtx, blind, scriptedRng([1, 1, 20, 2, 2, 2]), 'forward')).toBeNull();
    expect(nth(blind.crew, 0).hp).toBe(nth(atSite().crew, 0).hp - 3);
    expect(blind.log).toContain(
      'A tripwire shotgun goes off on a, who dodges the worst of it: 3 damage.',
    );
  });

  it('is seen by cameras, which alert the site', () => {
    const w = inside();
    stepCrew(crawlCtx, w, scriptedRng([]), 'right');
    expect(crawl(w).alerted).toBe(true);
    expect(w.log.at(-1)).toBe('A camera turns to follow the crew. The site is alerted.');
  });

  it('brings wanderers every 10 minutes on the odds, more often once alerted', () => {
    const w = inside();
    crawl(w).minutes = 9;
    stepCrew(crawlCtx, w, scriptedRng([2]), 'forward');
    expect(crawl(w).fight).toBeNull();
    crawl(w).minutes = 19;
    stepCrew(crawlCtx, w, scriptedRng([1, 1]), 'back');
    expect(crawl(w).fight).toMatchObject({ key: null, count: 2 });
    expect(w.log.at(-1)).toBe('Footsteps: something is coming.');
  });

  it('takes the stairs down and up, meeting the sentry below', () => {
    const w = inside();
    expect(takeStairs(crawlCtx, w, scriptedRng([]))).toBe('that’s the way out');
    stepCrew(crawlCtx, w, scriptedRng([]), 'forward');
    expect(takeStairs(crawlCtx, w, scriptedRng([]))).toBe('there are no stairs here');
    crawl(w).at = { x: 3, y: 1 };
    expect(takeStairs(crawlCtx, w, scriptedRng([]))).toBeNull();
    expect(crawl(w)).toMatchObject({
      level: 1,
      at: { x: 0, y: 0 },
      fight: { sentry: 'sentry-rifle', key: '1:1,0:sentry' },
    });
    expect(w.log).toContain('The crew goes down to Bottom.');
    crawl(w).fight = null;
    expect(takeStairs(crawlCtx, w, scriptedRng([]))).toBeNull();
    expect(crawl(w)).toMatchObject({ level: 0, at: { x: 3, y: 1 } });
  });

  it('names the stairs on a square, the first level’s stairs up being the way out', () => {
    const w = inside();
    const top = here(crawlCtx, w);
    expect(stairsAt(top, { x: 0, y: 0 })).toBe('out');
    expect(stairsAt(top, { x: 3, y: 1 })).toBe('down');
    expect(stairsAt(top, { x: 1, y: 0 })).toBeNull();
    crawl(w).at = { x: 3, y: 1 };
    takeStairs(crawlCtx, w, scriptedRng([]));
    crawl(w).fight = null;
    const below = here(crawlCtx, w);
    expect(stairsAt(below, { x: 0, y: 0 })).toBe('up');
  });
});
