import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { crewSide } from '../../../../src/game/cwn/wastes/party-side.ts';
import {
  hasQuarters,
  livingStrain,
  payLiving,
  squatting,
} from '../../../../src/game/cwn/wastes/care.ts';
import { lostRest } from '../../../../src/game/cwn/wastes/day.ts';
import { worsen } from '../../../../src/game/cwn/wastes/infection.ts';
import { fitPart, takeOffPart } from '../../../../src/game/cwn/wastes/refit.ts';
import { roadSkirmishBattle } from '../../../../src/game/cwn/wastes/road-skirmish.ts';
import { quarteredSlack, strainSlack } from '../../../../src/game/cwn/wastes/strain.ts';
import { camp } from '../../../../src/game/cwn/wastes/travel.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { operator } from './helpers.ts';
import { atGarage, design, fitting } from './refit-helpers.ts';
import { calm as ctx, splitCrew } from './split-helpers.ts';

// Living Quarters house the crew (CWN 3.2.1, 3.9.2); without them it squats (Sam's call, Living).
const quarters = fitting('living-quarters');
const rng = () => createRng('quarters');
const crew = () => [
  operator('a', { foci: [] }),
  operator('r', { foci: [{ id: 'roamer', level: 1 }] }),
  operator('d', { foci: [{ id: 'ace-driver', level: 1 }] }),
];
const strains = (w: WastesWorld) => w.crew.map((o) => livingStrain(ctx, w, o));

describe('a rig with no Living Quarters', () => {
  it('houses everyone as squatters, Ace Drivers and Roamers too', () => {
    const w = atGarage(crew());
    expect(strains(w)).toEqual([-1, 0, 0]);
    expect(takeOffPart(ctx, w, quarters, rng())).toBeNull();
    expect(strains(w)).toEqual([-2, -2, -2]);
    // A kept vehicle's quarters house no one.
    nth(w.fleet, 0).fittings = ['living-quarters'];
    expect(hasQuarters(ctx, w)).toBe(false);
    expect(fitPart(ctx, w, quarters, 'parts', 'scrap', rng())).toBeNull();
    expect(strains(w)).toEqual([-1, 0, 0]);
  });

  it('counts for a rig already built without them', () => {
    const w = atGarage(crew());
    design(w, 'car', ['armor-plating'], ['rifle']);
    expect(strains(w)).toEqual([-2, -2, -2]);
  });

  it('costs nothing to live in, and a month that ran out is due once they’re back', () => {
    const w = atGarage(crew());
    design(w, 'truck');
    w.living = { paidThrough: 30, squatting: true };
    w.day = 95;
    const { scrap } = w.stash;
    payLiving(ctx, w);
    expect(w.living).toEqual({ paidThrough: 30, squatting: false });
    expect(w.stash.scrap).toBe(scrap);
    w.rig.design = null;
    payLiving(ctx, w);
    expect(w.living).toEqual({ paidThrough: 124, squatting: false });
    expect(w.stash.scrap).toBeLessThan(scrap);
  });

  it('still heals the crew at night, where squatting in quarters doesn’t', () => {
    const night = (model: 'none' | 'quarters') => {
      const w = atGarage(crew());
      if (model === 'none') design(w, 'truck');
      w.living = { paidThrough: 30, squatting: true };
      w.crew = w.crew.map((o) => ({ ...o, hp: 1 }));
      const rest = [squatting(ctx, w), lostRest(ctx, w)];
      camp(ctx, w, rng());
      return [...rest, nth(w.crew, 0).hp > 1];
    };
    expect(night('none')).toEqual([false, null, true]);
    expect(night('quarters')).toEqual([true, 'the crew is squatting', false]);
    const split = splitCrew(['c']);
    split.living = { paidThrough: 30, squatting: true };
    split.rig.design = { model: 'truck', fittings: [], weapons: [] };
    camp(ctx, split, rng());
    expect(split.away?.lostRest).toBe(false);
  });

  it('turns no one Infected by itself', () => {
    const w = atGarage(crew());
    design(w, 'car');
    const a = nth(w.crew, 0);
    w.infected = ['a'];
    // Two under what quarters allow, and so over what a squatter can take after the next shift.
    w.strain = { a: quarteredSlack(ctx, w, a) - 2 };
    worsen(ctx, w, 0, 2);
    expect(strainSlack(ctx, w, a)).toBeLessThan(0);
    expect(w.crew).toHaveLength(3);
    worsen(ctx, w, 2, 4);
    expect(w.crew.map((o) => o.id)).toEqual(['r', 'd']);
  });

  it('is let off in a road skirmish', () => {
    const w = atGarage(crew());
    design(w, 'car');
    const room = (side: ReturnType<typeof crewSide>) =>
      side.find((c) => c.id === 'r')?.strain?.room;
    const real = room(crewSide(ctx, w, 'far', true)) as number;
    const practice = roadSkirmishBattle(ctx, w, [], 'far', rng());
    expect(room(practice.combatants)).toBe(real + 2);
  });
});
