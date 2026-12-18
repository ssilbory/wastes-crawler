import { describe, expect, it } from 'vitest';
import type { Facing } from '../../src/rules/grid.ts';
import { here, lockKey } from '../../src/game/cwn/crawl/levels.ts';
import { enterSite } from '../../src/game/cwn/crawl/walk.ts';
import { alertLine, crawlNotes, crawlTarget } from '../../src/render/crawl-notes.ts';
import { atSite, crawlCtx } from '../game/cwn/crawl/helpers.ts';
import { featuresOf, raiding } from '../game/cwn/crawl/raid-helpers.ts';
import { ctx } from '../game/cwn/wastes/helpers.ts';

/** The crew inside the test site, standing at a square and facing a way. */
function standing(x: number, y: number, facing: Facing, level = 0) {
  const w = atSite();
  enterSite(crawlCtx, w);
  const crawl = w.crawl as NonNullable<typeof w.crawl>;
  crawl.level = level;
  crawl.at = { x, y };
  crawl.facing = facing;
  return { w, crawl, h: here(crawlCtx, w) };
}

const trapName = (id: string) => crawlCtx.crawl.traps.find((t) => t.id === id)?.name;

describe('crawl notes', () => {
  it('names the way out on the first level, and stairs up and down below', () => {
    expect(crawlNotes(crawlCtx, standing(0, 0, 'e').h)).toEqual(['The way out to the rig.']);
    expect(crawlNotes(crawlCtx, standing(0, 0, 'e', 1).h)).toEqual(['Stairs up.']);
    expect(crawlNotes(crawlCtx, standing(3, 1, 'n').h)).toEqual(['Stairs down.']);
  });

  it('lists a cache, a safe, and a terminal on the square, and nothing for a camera', () => {
    expect(crawlNotes(crawlCtx, standing(1, 0, 'w').h)).toEqual(['A cache of salvage.']);
    expect(crawlNotes(crawlCtx, standing(0, 1, 'n').h)).toEqual(['A locked safe (difficulty 8).']);
    expect(crawlNotes(crawlCtx, standing(2, 1, 'n').h)).toEqual([]);
    expect(crawlNotes(crawlCtx, standing(2, 0, 'w').h)).toEqual([
      'A dead terminal: it wants a hacker.',
    ]);
  });

  it('warns of a locked door ahead until it is unlocked', () => {
    const { h } = standing(2, 0, 'e');
    expect(crawlNotes(crawlCtx, h)).toContain('A locked door ahead (difficulty 8).');
    expect(crawlTarget(crawlCtx, h)).toBe('Locked door ahead');
    const unlisted = { ...h, level: { ...h.level, locks: [] } };
    expect(crawlNotes(crawlCtx, unlisted)).toContain('A locked door ahead (difficulty ?).');
    h.state.unlocked.push(lockKey(0, { x: 2, y: 0 }, 'e'));
    expect(crawlNotes(crawlCtx, h)).toEqual(['A dead terminal: it wants a hacker.']);
    expect(crawlTarget(crawlCtx, h)).toBe('Door ahead');
  });

  it('names a trap ahead only once it is spotted', () => {
    const { h } = standing(0, 1, 'e');
    expect(crawlNotes(crawlCtx, h)).toEqual(['A locked safe (difficulty 8).']);
    expect(crawlTarget(crawlCtx, h)).toBe('Passage ahead');
    h.state.spotted.push('0:1,1:trap');
    const name = trapName('tripwire-shotgun');
    expect(name).toBeDefined();
    expect(crawlNotes(crawlCtx, h)).toContain(`${name} ahead.`);
    expect(crawlTarget(crawlCtx, h)).toBe(`${name} ahead`);
    const unknown = { ...crawlCtx, crawl: { ...crawlCtx.crawl, traps: [] } };
    expect(crawlNotes(unknown, h)).toContain('A trap ahead.');
  });

  it('reads a wall ahead, at the map edge too', () => {
    const { h } = standing(0, 0, 'n');
    expect(crawlTarget(crawlCtx, h)).toBe('Wall ahead');
    expect(crawlNotes(crawlCtx, h)).toEqual(['The way out to the rig.']);
  });
});

describe('crawl target', () => {
  it('names a sentry gun, placed foes, or unnamed foes first', () => {
    const { w, crawl } = standing(0, 0, 'e');
    const fight = { key: null, foes: null, sentry: 'sentry-rifle', rung: null, count: 1 };
    crawl.fight = fight;
    expect(crawlTarget(crawlCtx, here(crawlCtx, w))).toBe('A sentry gun');
    crawl.fight = { ...fight, sentry: null, count: 2 };
    expect(crawlTarget(crawlCtx, here(crawlCtx, w))).toBe('2 × foes');
    const thugs = crawlCtx.crawl.sites.find((s) => s.id === 'test-site')?.wanderers[0] ?? null;
    crawl.fight = { ...fight, sentry: null, foes: thugs, count: 2 };
    expect(crawlTarget(crawlCtx, here(crawlCtx, w))).toMatch(/^2 × \S/);
    expect(crawlTarget(crawlCtx, here(crawlCtx, w))).not.toBe('2 × foes');
    crawl.fight.rung = 'razor';
    expect(crawlTarget(crawlCtx, here(crawlCtx, w))).toMatch(/^Razor Kane and 2 × /);
    crawl.fight.sentry = 'ai-core';
    expect(crawlTarget(crawlCtx, here(crawlCtx, w))).toMatch(/^The Warden core and 2 × /);
    const [drone] = crawlCtx.ladder.magic.rungs;
    crawl.fight = {
      ...fight,
      sentry: null,
      foes: drone?.guards ?? null,
      rung: 'vr-drone',
      count: 2,
      also: (drone?.also ?? []).map((foes) => ({ foes, count: 1 })),
    };
    expect(crawlTarget(crawlCtx, here(crawlCtx, w))).toBe(
      'The Doorman, 2 × Cannibal Zombie, and 1 × VR Shambler',
    );
  });
});

describe('a raid’s notes', () => {
  it('note the camp’s parked vehicle on its square, and how roused the camp is', () => {
    const w = raiding();
    const crawl = w.crawl as NonNullable<typeof w.crawl>;
    crawl.at = (featuresOf(w, 'vehicle')[0] as { at: { x: number; y: number } }).at;
    expect(crawlNotes(ctx, here(ctx, w))).toContain('The camp’s motorcycle, parked.');
    expect(alertLine(here(ctx, w))).toBe('The camp is asleep');
    (crawl.raid as { runnerAt: number | null }).runnerAt = null;
    expect(crawlNotes(ctx, here(ctx, w))).not.toContain('The camp’s motorcycle, parked.');
    crawl.raid = null;
    expect(alertLine(here(ctx, w))).toBeNull();
  });
});
