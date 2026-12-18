import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { WastesWorldSchema } from '../../../../src/data/schemas/cwn/index.ts';
import { passDay } from '../../../../src/game/cwn/wastes/day.ts';
import {
  dismissGuard,
  dropLostGuards,
  guardsForHire,
  hireGuard,
  hireProblem,
  wageBill,
} from '../../../../src/game/cwn/wastes/guards.ts';
import { makeRoom, putOff } from '../../../../src/game/cwn/wastes/parting.ts';
import { passDays } from '../../../../src/game/cwn/wastes/rig-fights.ts';
import { stockSeats } from '../../../../src/game/cwn/wastes/rig-design.ts';
import { nth } from '../combat/helpers.ts';
import { at } from '../jobs/helpers.ts';
import { CORP, ELITE, guardIds, guardOf, MUSCLE, withGuard } from './guard-helpers.ts';
import { ctx } from './helpers.ts';
import { crewOf, rng, withCaptive } from './passenger-helpers.ts';
import { away, calm, crewOut, dice, splitCrew, thugs } from './split-helpers.ts';

const purse = (w: WastesWorld, bullets: number, scrap = 0) => {
  Object.assign(w.stash, { bullets, scrap });
  return w;
};
/** A crew of one whose living is paid for a month, so only wages come due. */
const paid = (bullets: number, scrap = 0) => purse(crewOut(['a']), bullets, scrap);

describe('hiring a guard', () => {
  it('pays the first day up front and takes a seat', () => {
    const w = purse(crewOf(1), 60);
    expect(hireGuard(ctx, w, MUSCLE, rng())).toBeNull();
    const g = nth(w.passengers, 0);
    expect(g).toMatchObject({ id: 'guard-1', kind: 'guard', type: MUSCLE, hp: 5, wage: 50 });
    expect(ctx.content.guardNames).toContain(g.name);
    expect(w.stash.bullets).toBe(10);
    expect(w.log.at(-1)).toBe(`${g.name} signs on for $50 a day (street muscle).`);
    expect(WastesWorldSchema.parse(w).passengers).toEqual(w.passengers);
  });

  it('pays in scrap what the bullets don’t cover', () => {
    const w = purse(crewOf(1), 15, 4);
    expect(hireGuard(ctx, w, MUSCLE, rng())).toBeNull();
    expect([w.stash.bullets, w.stash.scrap]).toEqual([0, 0]);
  });

  it('offers what the map’s depth allows, where there are people', () => {
    const types = (site: string) => guardsForHire(ctx, at(crewOf(1), site)).map((t) => t.id);
    expect(types('gate-nine')).toEqual([MUSCLE]);
    expect(types('cul-de-sac-seven')).toEqual([MUSCLE, CORP]);
    expect(types('saltlick')).toEqual([MUSCLE, CORP, ELITE]);
    expect(types('transit-hub')).toEqual([]);
    const w = crewOf(1);
    w.position = { col: 5, row: 5 };
    expect(guardsForHire(ctx, w)).toEqual([]);
  });

  it('says what stands in the way', () => {
    const w = purse(crewOf(1), 49);
    expect(hireProblem(ctx, w, MUSCLE)).toBe('that’s $50, and the rig holds $49');
    expect(hireGuard(ctx, w, CORP, rng())).toBe('no such guard is for hire here');
    w.encounter = thugs();
    expect(hireProblem(ctx, w, MUSCLE)).toBe('deal with the encounter first');
    const split = splitCrew(['c']);
    split.position = { col: 1, row: 1 };
    expect(hireProblem(calm, split, MUSCLE)).toBe('the rig is parked at 3,2: go back to it first');
  });

  it('stops at the last seat', () => {
    const seats = stockSeats(ctx);
    const w = purse(crewOf(seats - 1), 500);
    expect(hireGuard(ctx, w, MUSCLE, rng())).toBeNull();
    expect(hireProblem(ctx, w, MUSCLE)).toBe(`the rig carries ${seats}, and every seat is taken`);
    expect(w.stash.bullets).toBe(450);
  });

  it('gives two of a kind their own ids and names', () => {
    const c = { ...ctx, content: { ...ctx.content, guardNames: ['Ash', 'Bo'] } };
    const w = purse(crewOf(1), 500);
    const names = () => w.passengers.map((p) => p.name);
    hireGuard(c, w, MUSCLE, rng());
    hireGuard(c, w, MUSCLE, rng());
    expect([...names()].sort()).toEqual(['Ash', 'Bo']);
    expect(dismissGuard(w, 'guard-1')).toBeNull();
    const kept = nth(names(), 0);
    hireGuard(c, w, MUSCLE, rng());
    // The gap is filled, and names are only shared once every one is taken.
    expect(guardIds(w)).toEqual(['guard-2', 'guard-1']);
    expect(nth(names(), 1)).not.toBe(kept);
    hireGuard(c, w, MUSCLE, rng());
    expect(guardIds(w)).toEqual(['guard-2', 'guard-1', 'guard-3']);
    expect(['Ash', 'Bo']).toContain(nth(names(), 2));
  });
});

describe('letting a guard go', () => {
  it('pays nothing back, and works for one away from the group being played', () => {
    const w = withGuard(splitCrew(['c']), 'g', { post: 'rig' });
    const { bullets } = w.stash;
    expect(dismissGuard(w, 'g')).toBeNull();
    expect([guardIds(w), w.stash.bullets]).toEqual([[], bullets]);
    expect(w.log.at(-1)).toBe('g is paid off and leaves.');
  });

  it('waits for an encounter or a site to be dealt with, and needs a guard', () => {
    const w = withCaptive(withGuard(crewOf(1), 'g'));
    expect(dismissGuard(w, 'captive-water-hauler')).toBe('no such guard');
    w.encounter = thugs();
    expect(dismissGuard(w, 'g')).toBe('deal with the encounter first');
  });

  it('is what putting a guard off does, and makes room as it does for others', () => {
    const w = withGuard(splitCrew(['c']), 'g');
    expect(putOff(calm, w, 'g')).toBeNull();
    expect(guardIds(w)).toEqual([]);
    const full = withGuard(crewOf(stockSeats(ctx) - 1), 'g');
    full.freedCaptive = 'water-hauler';
    expect(makeRoom(ctx, full, rng(), 'g')).toBeNull();
    expect(full.passengers.map((p) => p.id)).toEqual(['captive-water-hauler']);
  });
});

describe('a guard’s wages (CWN 3.2.2)', () => {
  it('come due each day, every day of a long wait', () => {
    const w = withGuard(withGuard(paid(300), 'g'), 'h');
    expect(wageBill(w)).toBe(100);
    passDays(calm, w, dice(), 2);
    expect([w.stash.bullets, guardIds(w)]).toEqual([100, ['g', 'h']]);
    passDays(calm, w, dice(), 3);
    // A hundred for the third day, then nothing: the last day finds no one to pay.
    expect([w.stash.bullets, guardIds(w)]).toEqual([0, []]);
    expect(w.log).toContain('g leaves: the crew can’t pay the day’s $50.');
  });

  it('are paid from both purses, the rig’s first', () => {
    const w = withGuard(splitCrew([], {}, paid(90)), 'g', { type: CORP });
    Object.assign(away(w), { bullets: 70 });
    w.stash.bullets = 40;
    passDay(calm, w, dice());
    expect([w.stash.bullets, away(w).bullets]).toEqual([0, 10]);
  });

  it('lose the crew its dearest guards first when they can’t all be paid', () => {
    const w = withGuard(withGuard(withGuard(paid(120), 'm'), 'e', { type: ELITE }), 'c', {
      type: CORP,
    });
    passDay(calm, w, dice());
    expect([guardIds(w), w.stash.bullets]).toEqual([['m'], 70]);
    expect(w.log.filter((l) => l.includes('leaves'))).toEqual([
      'e leaves: the crew can’t pay the day’s $500.',
      'c leaves: the crew can’t pay the day’s $100.',
    ]);
  });

  it('come after the crew’s living', () => {
    const { price } = calm.content.living;
    const w = withGuard(paid(price + 49), 'g');
    w.living.paidThrough = w.day;
    passDay(calm, w, dice());
    expect([w.stash.bullets, w.living.squatting, guardIds(w)]).toEqual([49, false, []]);
  });
});

describe('a guard’s rest', () => {
  it('heals hit points by their hit dice and eases a point of Strain', () => {
    const w = withGuard(paid(300), 'g', { hp: 1, strain: 2 });
    passDay(calm, w, dice());
    expect(guardOf(w, 'g')).toMatchObject({ hp: 2, strain: 1 });
    passDay(calm, w, dice(), { rest: false });
    expect(guardOf(w, 'g')).toMatchObject({ hp: 2, strain: 1 });
    passDays(calm, w, dice(), 2);
    expect(guardOf(w, 'g')).toMatchObject({ hp: 4, strain: 0 });
  });

  it('is had at the rig, and not in a party camped cold', () => {
    const w = splitCrew(['c']);
    w.stash.bullets = 200;
    withGuard(withGuard(w, 'p', { hp: 1 }), 'r', { hp: 1, post: 'rig' });
    passDay(calm, w, dice());
    expect([guardOf(w, 'p').hp, guardOf(w, 'r').hp]).toEqual([1, 2]);
  });
});

describe('a guard of a kind the content no longer has', () => {
  it('is dropped from a save, and the rest stay', () => {
    const w = withCaptive(withGuard(withGuard(crewOf(1), 'g'), 'h'));
    guardOf(w, 'g').type = 'gone';
    dropLostGuards(ctx, w);
    expect(w.passengers.map((p) => p.id)).toEqual(['h', 'captive-water-hauler']);
  });
});
