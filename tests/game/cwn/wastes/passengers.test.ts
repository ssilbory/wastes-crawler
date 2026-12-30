import { describe, expect, it } from 'vitest';
import { aceOffers, aceStripProblem } from '../../../../src/game/cwn/wastes/ace-mod.ts';
import { removeMod } from '../../../../src/game/cwn/wastes/strip.ts';
import {
  aboard,
  restPassengers,
  seatFree,
  seatsProblem,
  statLine,
} from '../../../../src/game/cwn/wastes/passengers.ts';
import { joinProblem } from '../../../../src/game/cwn/wastes/recruit.ts';
import { passDay } from '../../../../src/game/cwn/wastes/travel.ts';
import { builtSeats, stockSeats } from '../../../../src/game/cwn/wastes/rig-design.ts';
import { rigDesign } from '../../../../src/game/cwn/wastes/world.ts';
import { nth } from '../combat/helpers.ts';
import { ctx, operator } from './helpers.ts';
import { crewOf, rng, withCaptive } from './passenger-helpers.ts';

const seats = stockSeats(ctx);
// The stock rig's seats without its factory Extra Seating.
const base = builtSeats(ctx, rigDesign(ctx));
const SEATING = 'extra-seating';

describe('the rig’s seats (CWN 3.9.0)', () => {
  it('are shared by the crew and their passengers', () => {
    const w = crewOf(seats - 1);
    expect(joinProblem(ctx, w, operator('x'))).toBeNull();
    withCaptive(w);
    expect([aboard(w), seatFree(ctx, w)]).toEqual([seats, false]);
    expect(joinProblem(ctx, w, operator('x'))).toBe(
      `the rig carries ${seats}, passengers included`,
    );
  });

  it('can’t be stripped from under anyone', () => {
    const w = crewOf(base);
    w.rig.mods = [SEATING];
    w.rig.factory = [];
    expect(seatsProblem(ctx, w, { mods: [] })).toBeNull();
    withCaptive(w);
    const why = `${base + 1} ride in the rig, and it would seat ${base}`;
    expect(seatsProblem(ctx, w, { mods: [] })).toBe(why);
    expect(removeMod(ctx, w, SEATING, rng())).toBe(why);
    expect(w.rig.mods).toEqual([SEATING]);
    // A mod that never held a seat comes off even with the rig over full.
    w.rig.mods = [SEATING, 'engine-1'];
    w.rig.backlog = { [SEATING]: 8 };
    expect(seatsProblem(ctx, w, { mods: [SEATING] })).toBeNull();
    w.passengers = [];
    expect(removeMod(ctx, w, SEATING, rng())).toBeNull();
  });

  it('count the free mod too, stripped or swapped', () => {
    const w = withCaptive(crewOf(base));
    w.crew = w.crew.map((o, i) =>
      i > 0 ? o : { ...o, foci: [{ id: 'ace-driver', level: 2 }], skills: { fix: 1, drive: 1 } },
    );
    w.rig.mods = [];
    w.rig.factory = [];
    w.rig.ace = { mod: SEATING, driver: nth(w.crew, 0).id };
    w.position = { col: 14, row: 12 };
    const why = `${base + 1} ride in the rig, and it would seat ${base}`;
    expect(aceStripProblem(ctx, w)).toBe(why);
    expect(aceOffers(ctx, w).find((o) => o.mod.id === 'engine-1')?.problem).toBe(why);
    w.passengers = [];
    expect(aceStripProblem(ctx, w)).toBeNull();
  });
});

describe('a passenger’s rest (CWN 2.5.3)', () => {
  it('heals them by their hit dice, up to their stat line', () => {
    const w = withCaptive(crewOf(1));
    const p = nth(w.passengers, 0);
    expect(p).toMatchObject({ id: 'captive-water-hauler', hp: 5 });
    p.hp = 1;
    restPassengers(ctx, w, () => true);
    expect(nth(w.passengers, 0).hp).toBeGreaterThan(1);
    for (let i = 0; i < 9; i++) restPassengers(ctx, w, () => true);
    expect(nth(w.passengers, 0).hp).toBe(statLine(ctx, p).hp);
  });

  it('comes with the crew’s night, and not a night without rest', () => {
    const w = withCaptive(crewOf(1));
    nth(w.passengers, 0).hp = 1;
    passDay(ctx, w, rng(), { rest: false });
    expect(nth(w.passengers, 0).hp).toBe(1);
    passDay(ctx, w, rng());
    expect(nth(w.passengers, 0).hp).toBeGreaterThan(1);
  });

  it('costs the crew no living', () => {
    const spent = (passengers: boolean) => {
      const w = crewOf(2);
      if (passengers) withCaptive(w);
      w.crew = w.crew.map((o) => ({ ...o, cash: 5000 }));
      w.day = 40;
      passDay(ctx, w, rng());
      return [w.crew.map((o) => o.cash), w.stash.bullets, w.stash.scrap];
    };
    expect(spent(true)).toEqual(spent(false));
  });
});
