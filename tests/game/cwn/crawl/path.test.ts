import { describe, expect, it } from 'vitest';
import { here, lockKey } from '../../../../src/game/cwn/crawl/levels.ts';
import { crawlPath, walkCrew } from '../../../../src/game/cwn/crawl/path.ts';
import { enterSite } from '../../../../src/game/cwn/crawl/walk.ts';
import type { WalkResult } from '../../../../src/rules/grid-path.ts';
import type { Rng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { atSite, crawlCtx, lead } from './helpers.ts';

const EVERY = ['0,0', '1,0', '2,0', '3,0', '0,1', '1,1', '2,1', '3,1'];

/** The crew inside the test site with its first level mapped, and the camera already passed. */
function inside(ops = [lead()]) {
  const w = atSite(ops);
  enterSite(crawlCtx, w);
  const crawl = w.crawl as NonNullable<typeof w.crawl>;
  crawl.seen = { 0: [...EVERY] };
  crawl.alerted = true;
  return { w, crawl };
}

/** Walks until the walk ends, returning each step's result. */
function walk(w: ReturnType<typeof atSite>, to: { x: number; y: number }, rng: Rng) {
  const out: WalkResult[] = [];
  for (let i = 0; i < 20; i++) {
    const r = walkCrew(crawlCtx, w, rng, to);
    out.push(r);
    if (r.kind !== 'moved') break;
  }
  return out;
}

describe('crawlPath', () => {
  it('goes through seen squares only, round spotted traps and locked doors', () => {
    const { w, crawl } = inside();
    const h = () => here(crawlCtx, w);
    expect(crawlPath(h(), { x: 0, y: 1 })).toEqual([{ x: 0, y: 1 }]);
    expect(crawlPath(h(), { x: 3, y: 0 })).toBeNull();
    h().state.unlocked.push(lockKey(0, { x: 2, y: 0 }, 'e'));
    expect(crawlPath(h(), { x: 3, y: 0 })).toHaveLength(3);
    expect(crawlPath(h(), { x: 1, y: 1 })).toEqual([
      { x: 1, y: 0 },
      { x: 1, y: 1 },
    ]);
    h().state.spotted.push('0:1,1:trap');
    expect(crawlPath(h(), { x: 1, y: 1 })).toBeNull();
    // A disarmed trap is safe to cross.
    h().state.done.push('0:1,1:trap');
    expect(crawlPath(h(), { x: 1, y: 1 })).toHaveLength(2);
    crawl.seen = { 0: ['0,0'] };
    expect(crawlPath(h(), { x: 1, y: 0 })).toBeNull();
    crawl.seen = {};
    expect(crawlPath(h(), { x: 0, y: 0 })).toBeNull();
  });

  it('takes a secret door for the wall it looks', () => {
    const { w } = inside();
    const h = here(crawlCtx, w);
    const map = { ...h.map, edge: () => 'secret' as const };
    expect(crawlPath({ ...h, map }, { x: 1, y: 0 })).toBeNull();
  });
});

describe('walkCrew', () => {
  it('turns to face each step and walks to the square', () => {
    const { w, crawl } = inside();
    expect(walk(w, { x: 2, y: 0 }, scriptedRng([]))).toEqual([
      { kind: 'moved' },
      { kind: 'arrived' },
    ]);
    expect(crawl).toMatchObject({ at: { x: 2, y: 0 }, facing: 'e', minutes: 2 });
    expect(walkCrew(crawlCtx, w, scriptedRng([]), { x: 2, y: 0 })).toEqual({ kind: 'arrived' });
    expect(walk(w, { x: 2, y: 1 }, scriptedRng([])).at(-1)).toEqual({ kind: 'arrived' });
    expect(crawl.facing).toBe('s');
  });

  it('stops where there is no known way, and over a fight', () => {
    const { w, crawl } = inside();
    expect(walkCrew(crawlCtx, w, scriptedRng([]), { x: 3, y: 0 })).toEqual({
      kind: 'stopped',
      reason: 'no known way leads there',
    });
    here(crawlCtx, w).state.unlocked.push(lockKey(0, { x: 2, y: 0 }, 'e'));
    expect(walk(w, { x: 3, y: 0 }, scriptedRng([2])).at(-1)).toEqual({
      kind: 'stopped',
      reason: null,
    });
    expect(crawl.fight).toMatchObject({ key: '0:3,0:foes' });
    expect(walkCrew(crawlCtx, w, scriptedRng([]), { x: 0, y: 0 })).toEqual({
      kind: 'stopped',
      reason: null,
    });
    expect(walkCrew(crawlCtx, { ...w, crawl: null }, scriptedRng([]), { x: 0, y: 0 })).toEqual({
      kind: 'stopped',
      reason: null,
    });
  });

  it('stops short when a trap ahead is spotted, and goes round it after', () => {
    const { w, crawl } = inside();
    crawl.at = { x: 2, y: 1 };
    // Notice 1 + 2d6 against 8.
    expect(walkCrew(crawlCtx, w, scriptedRng([4, 3]), { x: 0, y: 1 })).toEqual({
      kind: 'stopped',
      reason: 'The crew spots a tripwire shotgun ahead.',
    });
    expect(crawl).toMatchObject({ at: { x: 2, y: 1 }, facing: 'w' });
    expect(walk(w, { x: 0, y: 1 }, scriptedRng([])).at(-1)).toEqual({ kind: 'arrived' });
    expect(crawl.minutes).toBe(4);
  });

  it('stops when a trap goes off, or the crew is lost to it', () => {
    const { w, crawl } = inside();
    crawl.at = { x: 1, y: 0 };
    // Missed (1 + 1 + 1), then the lead's Evasion save (20) halves 3d4 of 2s.
    expect(walkCrew(crawlCtx, w, scriptedRng([1, 1, 20, 2, 2, 2]), { x: 1, y: 1 })).toEqual({
      kind: 'stopped',
      reason: 'A tripwire shotgun goes off on a, who dodges the worst of it: 3 damage.',
    });
    const frail = inside([lead({ hp: 1 })]);
    frail.crawl.at = { x: 1, y: 0 };
    expect(walkCrew(crawlCtx, frail.w, scriptedRng([1, 1, 1, 2, 2, 2]), { x: 1, y: 1 })).toEqual({
      kind: 'stopped',
      reason: null,
    });
    expect(frail.w).toMatchObject({ over: true, crawl: null });
  });

  it('stops when a camera alerts the site', () => {
    const { w, crawl } = inside();
    crawl.alerted = false;
    expect(walkCrew(crawlCtx, w, scriptedRng([]), { x: 0, y: 1 })).toEqual({
      kind: 'stopped',
      reason: 'A camera turns to follow the crew. The site is alerted.',
    });
  });

  it('stops on picking up a hacker left behind', () => {
    const { w, crawl } = inside();
    crawl.hacker = { id: 'a', level: 0, at: { x: 1, y: 0 } };
    expect(walkCrew(crawlCtx, w, scriptedRng([]), { x: 2, y: 0 })).toEqual({
      kind: 'stopped',
      reason: `The crew is back with ${w.crew[0]?.name}.`,
    });
    expect(crawl.hacker).toBeNull();
  });

  it('stops on its first step when the hacker stays behind, jacked in by cable', () => {
    const { w, crawl } = inside([lead(), lead({ id: 'b', name: 'b' })]);
    const hacker = w.crew[0] as (typeof w.crew)[number];
    w.net = {
      site: crawl.site,
      level: 0,
      hacker: hacker.id,
      node: 'server',
      via: 'cable',
      jack: { level: 0, at: { x: 0, y: 0 } },
      round: 1,
      main: false,
      move: false,
      free: false,
      shield: 0,
      running: [],
      outUntil: null,
      log: [],
    };
    expect(walkCrew(crawlCtx, w, scriptedRng([]), { x: 2, y: 0 })).toEqual({
      kind: 'stopped',
      reason: `${hacker.name} stays behind, jacked in.`,
    });
    expect(crawl).toMatchObject({
      at: { x: 1, y: 0 },
      hacker: { id: hacker.id, level: 0, at: { x: 0, y: 0 } },
    });
  });

  it('stops when a wandering-foe check after a step starts a fight', () => {
    const { w, crawl } = inside();
    // The step takes the tenth minute, when a check falls due: 1 in 3 once the site is alerted.
    crawl.minutes = 9;
    expect(walkCrew(crawlCtx, w, scriptedRng([1, 1, 1, 1, 1, 1]), { x: 2, y: 0 })).toEqual({
      kind: 'stopped',
      reason: null,
    });
    expect(crawl).toMatchObject({ at: { x: 1, y: 0 }, minutes: 10, fight: { key: null } });
    expect(w.log.at(-1)).toBe('Footsteps: something is coming.');
  });
});
