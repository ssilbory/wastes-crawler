import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import {
  buyLead,
  campName,
  defendersTold,
  hideoutAt,
  hideoutState,
  knownHideouts,
  leadPrice,
  leadProblem,
  leadsForSale,
  ridePrice,
  rideName,
  rigBarred,
  waitForDark,
  waitProblem,
} from '../../../../src/game/cwn/wastes/hideouts.ts';
import { saleProblem, sellVehicle } from '../../../../src/game/cwn/wastes/fleet-garage.ts';
import { driveTo, step } from '../../../../src/game/cwn/wastes/travel.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { wastesCells, type WastesCell } from '../../../../src/render/wastes-view.ts';
import { distance } from '../../../../src/rules/hex.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { byCamp, campOf, JACKALS } from '../crawl/raid-helpers.ts';
import { ctx, kept, operator } from './helpers.ts';

const { hideout: jackals } = campOf();
const GATE = { col: 2, row: 12 };
const TOWN = { col: 14, row: 12 };
const MARKET = { col: 20, row: 4 };

const inTown = (at = GATE): WastesWorld => {
  const w = newWastesWorld(ctx, [operator('a')], createRng('leads'));
  w.position = { ...at };
  w.stash.bullets = 500;
  w.stash.scrap = 0;
  return w;
};
const car = { model: 'car', hp: 9, fuel: 0, fault: true };

describe('a camp’s name and state', () => {
  it('reads mid-sentence, and is untouched until raided', () => {
    expect(campName(jackals)).toBe("the Chrome Jackals' camp");
    expect(campName({ name: 'Bone yard' })).toBe('Bone yard');
    const w = inTown();
    expect(hideoutState(w, jackals)).toEqual({
      taken: false,
      defendersLeft: jackals.defenders,
      ran: false,
    });
    w.hideouts = { [JACKALS]: { taken: true, defendersLeft: 0, ran: true } };
    expect(hideoutState(w, jackals)).toEqual({ taken: true, defendersLeft: 0, ran: true });
  });
});

describe('buying a lead', () => {
  it('is offered in towns and gates for every camp on the map, never at a crawl site', () => {
    expect(leadsForSale(ctx, inTown()).map((h) => h.id)).toEqual([
      'chrome-jackals-camp',
      'rust-saints-yard',
      'scrapjaw-camp',
    ]);
    expect(leadsForSale(ctx, inTown({ col: 25, row: 18 }))).toEqual([]);
    expect(leadsForSale(ctx, inTown({ col: 0, row: 0 }))).toEqual([]);
  });

  it('costs the lead at the map’s markup, paid in bullets then scrap', () => {
    const w = inTown();
    expect(leadPrice(ctx, w, jackals)).toBe(100);
    expect(buyLead(ctx, w, JACKALS)).toBeNull();
    expect([w.leads, w.stash.bullets]).toEqual([
      [JACKALS],
      500 - 100 / ctx.content.currency.bullet,
    ]);
    expect(w.log.at(-1)).toBe("For $100, the crew learns where the Chrome Jackals' camp is: 16,4.");
    expect(knownHideouts(ctx, w).map((h) => h.id)).toEqual([JACKALS]);
    expect(hideoutAt(ctx, w, jackals)).toBe(jackals);
    expect(hideoutAt(ctx, w, GATE)).toBeNull();
  });

  it('can’t be bought twice, unknown, while busy, or without the money', () => {
    const w = inTown();
    buyLead(ctx, w, JACKALS);
    expect(buyLead(ctx, w, JACKALS)).toBe('the crew already knows where it is');
    expect(leadProblem(ctx, w, 'nowhere')).toBe('no one here knows of that camp');
    w.stash.bullets = 0;
    expect(leadProblem(ctx, w, 'rust-saints-yard')).toBe('that’s $100, and the crew holds $0');
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(leadProblem(ctx, w, 'rust-saints-yard')).toBe('deal with the encounter first');
  });

  it('tells about how many hold the camp, within one, the same each time', () => {
    const w = inTown();
    const told = defendersTold(w, jackals);
    expect(Math.abs(told - jackals.defenders)).toBeLessThanOrEqual(1);
    expect(defendersTold(w, jackals)).toBe(told);
    expect(defendersTold(w, { ...jackals, defenders: 0 })).toBeGreaterThanOrEqual(1);
  });
});

describe('the rig and a known camp', () => {
  it('can’t drive into it, and goes round it', () => {
    const w = inTown(MARKET);
    w.rig.fuel = 50;
    expect(rigBarred(ctx, w, jackals)).toBeNull();
    w.leads = [JACKALS];
    const why =
      "travel won’t take the rig into the Chrome Jackals' camp: park it and go on foot, or drive in from beside it";
    expect(rigBarred(ctx, w, jackals)).toBe(why);
    expect(driveTo(ctx, w, jackals, createRng('d'))).toBe(why);
    w.position = { col: 15, row: 4 };
    expect(distance(w.position, jackals)).toBe(1);
    expect(step(ctx, w, jackals, createRng('d'))).toBe(why);
    const beyond = { col: 17, row: 4 };
    const trail: { col: number; row: number }[] = [];
    expect(driveTo(ctx, w, beyond, createRng('d'), trail)).toBeNull();
    expect(trail).not.toContainEqual({ col: jackals.col, row: jackals.row });
  });

  it('drives into one taken already', () => {
    const w = inTown(MARKET);
    w.leads = [JACKALS];
    w.hideouts = { [JACKALS]: { taken: true, defendersLeft: 0, ran: false } };
    expect(rigBarred(ctx, w, jackals)).toBeNull();
  });

  it('lets the party walk in', () => {
    const w = byCamp();
    w.position = { ...(w.away?.rigAt as { col: number; row: number }) };
    expect(step(ctx, w, jackals, createRng('d'))).not.toMatch(/won’t take the rig into/);
  });
});

describe('waiting for dark', () => {
  it('jumps to dusk beside a camp, free and quiet', () => {
    const w = byCamp({ night: false });
    expect(waitForDark(ctx, w)).toBeNull();
    expect(w.steps).toBe(ctx.content.raids.nightStep);
    expect(w.log.at(-1)).toBe('The party lies low and waits for dark.');
    expect(waitProblem(ctx, w)).toBe('it’s already dark');
  });

  it('needs a standing camp, the party on foot, and no one about', () => {
    expect(waitForDark(ctx, byCamp({ night: false, known: false }))).toBe(
      'there’s no camp to watch here',
    );
    const taken = byCamp({ night: false });
    taken.hideouts = { [JACKALS]: { taken: true, defendersLeft: 0, ran: false } };
    expect(waitProblem(ctx, taken)).toBe('there’s no camp to watch here');
    const rig = byCamp({ night: false });
    rig.away = null;
    expect(waitProblem(ctx, rig)).toBe('the rig can’t wait here unseen: park it and go on foot');
    const busy = byCamp({ night: false });
    busy.over = true;
    expect(waitProblem(ctx, busy)).toBe('the game is over');
  });
});

describe('selling a stolen vehicle', () => {
  it('pays a quarter of list times its share of hit points', () => {
    expect(rideName(ctx, car)).toBe('Car');
    const v = ctx.data.vehicles.find((x) => x.id === 'car') as { cost: number; hp: number };
    expect(ridePrice(ctx, car)).toBe(Math.floor((v.cost * 0.25 * 9) / v.hp));
  });

  it('sells at a garage for scrap and bullets, and only there', () => {
    const w = inTown(TOWN);
    w.fleet = [kept(car), kept({ ...car, model: 'motorcycle', hp: 1 }, 'vehicle-2')];
    const price = ridePrice(ctx, car);
    expect(sellVehicle(ctx, w, 'vehicle-1')).toBeNull();
    const { scrap, bullet } = ctx.content.currency;
    expect([w.stash.scrap, w.stash.bullets]).toEqual([
      Math.floor(price / scrap),
      500 + Math.floor((price % scrap) / bullet),
    ]);
    expect(w.fleet.map((v) => v.model)).toEqual(['motorcycle']);
    expect(w.log.at(-1)).toBe(`The garage buys the car for $${price}.`);
    expect(saleProblem(ctx, w, 'vehicle-9')).toBe('there’s no such vehicle');
    const far = inTown(MARKET);
    far.fleet = [kept(car)];
    expect(sellVehicle(ctx, far, 'vehicle-1')).toBe('that takes a garage');
    const parked = byCamp();
    parked.fleet = [kept(car)];
    expect(saleProblem(ctx, parked, 'vehicle-1')).not.toBeNull();
  });
});

describe('known camps on the map', () => {
  it('show once their lead is bought, fog or not, and say when taken', () => {
    const w = inTown();
    const cell = () =>
      wastesCells(w, ctx.content, [], null, 10).find((c) => c.key === '16,4') as WastesCell;
    expect(cell()).toMatchObject({ site: null, siteKind: null });
    w.leads = [JACKALS];
    expect(cell()).toMatchObject({
      site: "The Chrome Jackals' camp",
      siteKind: 'hideout',
      label: "The Chrome Jackals' camp (16,4)",
    });
    w.hideouts = { [JACKALS]: { taken: true, defendersLeft: 0, ran: false } };
    expect(cell().site).toBe("The Chrome Jackals' camp, taken");
  });
});
