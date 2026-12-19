import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { jobBonus } from '../../../../src/game/cwn/wastes/camp-checks.ts';
import {
  searchedHere,
  searchForScrap,
  searchProblem,
} from '../../../../src/game/cwn/wastes/foot-search.ts';
import { DAY_SPENT } from '../../../../src/game/cwn/wastes/travel.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedThen } from '../../../helpers/scripted-rng.ts';
import { byCamp } from '../crawl/raid-helpers.ts';
import { ctx, operator } from './helpers.ts';

const s = (faces: number[]) => scriptedThen(faces, createRng('search'));
const scout = () => operator('scout', { name: 'Scout', skills: { survive: 2 } });

/** A party on foot by day, a scout with Survive among them, off any site. */
function onFoot(): WastesWorld {
  const w = byCamp({ night: false, ops: [operator('a', { skills: {} }), scout()] });
  w.leads = [];
  return w;
}

const scrap = (w: WastesWorld) => w.away?.finds.scrap;

describe('searching a hex for scrap on foot', () => {
  it('is for a party on foot with time and someone standing, once a hex a day', () => {
    const w = onFoot();
    expect(searchProblem(ctx, w)).toBeNull();
    expect(searchProblem(ctx, { ...w, away: null })).toBe(
      'only a party on foot searches for scrap',
    );
    expect(searchProblem(ctx, { ...w, over: true })).toBe('the game is over');
    expect(searchProblem(ctx, { ...w, steps: ctx.content.travel.stepsPerDay - 1 })).toBe(DAY_SPENT);
    const down = onFoot();
    for (const o of down.crew) o.hp = 0;
    expect(searchProblem(ctx, down)).toBe('no one in the party is on their feet');
  });

  it('has the best searcher roll, wherever they stand in the party', () => {
    const w = byCamp({ night: false, ops: [scout(), operator('a', { skills: {} })] });
    w.leads = [];
    expect(searchForScrap(ctx, w, s([6, 6, 1]))).toBeNull();
    expect(w.log.at(-1)).toMatch(/^Scout searches/);
  });

  it('finds scrap for the party, the best searcher rolling, and takes two eighths', () => {
    const w = onFoot();
    const steps = w.steps;
    const bonus = jobBonus(ctx, scout(), 'scavenge');
    expect(searchForScrap(ctx, w, s([6, 6, 3]))).toBeNull();
    expect([scrap(w), w.stash.scrap, w.steps]).toEqual([3, 0, steps + 2]);
    expect(w.log.at(-1)).toBe(`Scout searches the hex for scrap (${12 + bonus} vs 8): 3 scrap.`);
    expect(searchedHere(w)).toBe(true);
    expect(searchForScrap(ctx, w, s([6, 6, 3]))).toBe('the party searched this hex today');
    w.position = { col: 16, row: 5 };
    expect(searchForScrap(ctx, w, s([6, 6, 1]))).toBeNull();
    expect(w.searched?.hexes).toEqual(['city-edge:16,4', 'city-edge:16,5']);
    w.position = { col: 16, row: 4 };
    w.day += 1;
    w.steps = 0;
    expect(searchProblem(ctx, w)).toBeNull();
  });

  it('comes up empty, and failing badly off a site draws the map’s foes', () => {
    const near = onFoot();
    const bonus = jobBonus(ctx, scout(), 'scavenge');
    const short = 7 - bonus;
    expect(searchForScrap(ctx, near, s([1, short - 1]))).toBeNull();
    expect(near.log.at(-1)).toBe(
      'Scout searches the hex for scrap (7 vs 8): nothing worth taking.',
    );
    expect(near.encounter).toBeNull();
    const bad = onFoot();
    expect(searchForScrap(ctx, bad, s([1, 1]))).toBeNull();
    expect(bad.log).toContain(
      `Scout searches the hex for scrap (${2 + bonus} vs 8) and draws attention.`,
    );
    expect(bad.encounter).not.toBeNull();
    const town = onFoot();
    town.position = { col: 2, row: 12 };
    expect(searchForScrap(ctx, town, s([1, 1]))).toBeNull();
    expect([town.encounter, town.log.at(-1)]).toEqual([
      null,
      `Scout searches the hex for scrap (${2 + bonus} vs 8): nothing worth taking.`,
    ]);
  });

  it('stops if the hours searching end the game', () => {
    const w = onFoot();
    w.crew = w.crew.filter((o) => o.id === 'scout');
    w.infected = ['scout'];
    w.strain = { scout: 100 };
    expect(searchForScrap(ctx, w, s([]))).toBeNull();
    expect(w.over).toBe(true);
  });

  it('has the next best search if the hours kill the best searcher', () => {
    const w = onFoot();
    w.infected = ['scout'];
    w.strain = { scout: 100 };
    expect(searchForScrap(ctx, w, s([6, 6, 1]))).toBeNull();
    expect(w.over).toBe(false);
    expect(w.log.at(-1)).toMatch(/^a searches the hex for scrap/);
    const down = onFoot();
    down.infected = ['scout'];
    down.strain = { scout: 100 };
    down.crew = down.crew.map((o) => (o.id === 'a' ? { ...o, hp: 0 } : o));
    expect(searchForScrap(ctx, down, s([]))).toBeNull();
    expect(down.log.at(-1)).toBe('No one in the party is left on their feet to search.');
  });
});
