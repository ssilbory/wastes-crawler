import { describe, expect, it } from 'vitest';
import { MAX_NIGHTS, travelTo } from '../../../../src/game/cwn/wastes/journey.ts';
import { DAY_SPENT, driveTo } from '../../../../src/game/cwn/wastes/travel.ts';
import type { Hex } from '../../../../src/rules/hex.ts';
import {
  newWastesWorld,
  rigDaily,
  type WastesContext,
} from '../../../../src/game/cwn/wastes/world.ts';
import type { Rng } from '../../../../src/rules/rng.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { operator, tiny, tinyCtx } from './helpers.ts';

// Sam's call (Chrome Wastes: Travel): one button drives, camps as needed, and stops for trouble.
/** Every die its highest: no encounters on the road. */
const high: Rng = { next: () => 0.999, int: (_min, max) => max, state: () => [1, 2, 3, 4] };
const quiet: WastesContext = {
  ...tinyCtx,
  content: {
    ...tiny,
    maps: tiny.maps.map((m) => ({
      ...m,
      encounterOdds: { road: 99, ordinary: 99, dangerous: 99 },
    })),
  },
};
const fresh = () => newWastesWorld(quiet, [operator('a')], createRng('j'));

describe('one-button travel', () => {
  it('records only driven hexes, including a stop for an encounter', () => {
    const w = fresh();
    const trail: Hex[] = [];
    const to = { col: 4, row: 1 };
    w.steps = 7;
    expect(driveTo(quiet, w, to, high, trail)).toBe(DAY_SPENT);
    expect(trail).toEqual([{ col: 2, row: 1 }]);
    expect(driveTo(quiet, w, to, high, trail)).toBe(DAY_SPENT);
    expect(trail).toHaveLength(1);
    w.steps = 0;
    const meet: Rng = { ...high, int: (min) => min };
    expect(driveTo(tinyCtx, w, to, meet, trail)).toBeNull();
    expect(w.encounter).not.toBeNull();
    expect(trail).toEqual([
      { col: 2, row: 1 },
      { col: 3, row: 1 },
    ]);
  });

  it('keeps a continuous trail across nights without changing the saved world', () => {
    const w = fresh();
    w.steps = 7;
    const control = structuredClone(w);
    const trail: Hex[] = [];
    const to = { col: 4, row: 1 };
    expect(travelTo(quiet, w, to, high, MAX_NIGHTS, trail)).toBeNull();
    expect(trail).toEqual([2, 3, 4].map((col) => ({ col, row: 1 })));
    travelTo(quiet, control, to, high);
    expect(w).toEqual(control);
  });

  it('drives to the hex in a day', () => {
    const w = fresh();
    expect(travelTo(quiet, w, { col: 4, row: 1 }, high)).toBeNull();
    expect(w.position).toEqual({ col: 4, row: 1 });
    expect(w.day).toBe(1);
    expect(travelTo(quiet, w, { col: 4, row: 1 }, high)).toBe('the rig is already there');
  });

  it('camps when the day runs out, and drives on in the morning', () => {
    const w = fresh();
    w.steps = 7;
    expect(travelTo(quiet, w, { col: 3, row: 1 }, high)).toBeNull();
    expect([w.day, w.position]).toEqual([2, { col: 3, row: 1 }]);
    expect(w.log).toContain('Day 2. The crew wakes in the rig.');
  });

  it('stops after a night if the fuel won’t last another day', () => {
    const w = fresh();
    w.steps = 7;
    w.rig.spare = 0;
    w.rig.fuel = rigDaily(quiet) - 0.5;
    const trail: Hex[] = [];
    expect(travelTo(quiet, w, { col: 3, row: 1 }, high, MAX_NIGHTS, trail)).toBe(
      'fuel is running low: refuel before travelling on',
    );
    expect(trail).toEqual([{ col: 2, row: 1 }]);
    expect(w.day).toBe(2);
    expect(w.log.at(-1)).toBe('The rig stops: the fuel won’t last another day’s driving.');
  });

  it('stops for an encounter, a road it can’t take, or too many nights', () => {
    const w = newWastesWorld(tinyCtx, [operator('a')], createRng('j'));
    const meet: Rng = { ...high, int: (min) => min };
    expect(travelTo(tinyCtx, w, { col: 4, row: 1 }, meet)).toBeNull();
    expect(w.encounter).not.toBeNull();
    const v = fresh();
    expect(travelTo(quiet, v, { col: 0, row: 1 }, high)).toBe('there’s no way there');
    v.steps = 7;
    expect(travelTo(quiet, v, { col: 4, row: 1 }, high, 0)).toBe(
      'still on the road after 0 nights: travel on',
    );
    expect(MAX_NIGHTS).toBe(14);
  });

  it('ends if the night takes the last of the crew', () => {
    const w = fresh();
    w.steps = 7;
    w.infected = ['a'];
    w.strain = { a: 99 };
    // Off the highway, the next hex takes two eighths: none left today, so the rig camps first.
    expect(travelTo(quiet, w, { col: 1, row: 0 }, high)).toBeNull();
    expect(w.over).toBe(true);
  });
});
