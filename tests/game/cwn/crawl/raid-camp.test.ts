import { describe, expect, it } from 'vitest';
import {
  driveToRig,
  leaveVehicle,
  raidCamp,
  raidProblem,
  takeVehicle,
} from '../../../../src/game/cwn/crawl/raid-camp.ts';
import { driveProblem, rideNeeds } from '../../../../src/game/cwn/wastes/ride-home.ts';
import { leaveSite, stepCrew } from '../../../../src/game/cwn/crawl/walk.ts';
import { lootCache } from '../../../../src/game/cwn/crawl/act.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedThen } from '../../../helpers/scripted-rng.ts';
import { ctx, operator } from '../wastes/helpers.ts';
import { lead } from './helpers.ts';
import {
  byCamp,
  campOf,
  crawlOf,
  featuresOf,
  JACKALS,
  raidOf,
  raiding,
  standAt,
} from './raid-helpers.ts';

const rest = createRng('rest');
const s = (faces: number[]) => scriptedThen(faces, rest);
const { hideout: jackals } = campOf();

/** The party on the camp's vehicle, the raid under way. */
function atVehicle(opts: Parameters<typeof raiding>[0] = {}) {
  const w = raiding(opts);
  standAt(w, (featuresOf(w, 'vehicle')[0] as { at: { x: number; y: number } }).at);
  return w;
}

/** The party in the stolen vehicle, the camp taken. */
function inRide(faces = [6, 6, 4, 4]) {
  const w = atVehicle();
  expect(takeVehicle(ctx, w, s(faces))).toBeNull();
  return w;
}

describe('going into a camp', () => {
  it('needs a known camp here, standing, and the party on foot', () => {
    expect(raidProblem(ctx, byCamp())).toBeNull();
    expect(raidProblem(ctx, byCamp({ known: false }))).toBe('there’s no known camp here');
    const taken = byCamp();
    taken.hideouts = { [JACKALS]: { taken: true, defendersLeft: 0, ran: false } };
    expect(raidCamp(ctx, taken)).toBe("the Chrome Jackals' camp has fallen already");
    const rig = byCamp();
    rig.away = null;
    expect(raidProblem(ctx, rig)).toBe('park the rig and go on foot');
    const busy = byCamp();
    busy.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(raidProblem(ctx, busy)).toBe('deal with the encounter first');
    const riding = byCamp();
    (riding.away as NonNullable<typeof riding.away>).ride = {
      model: 'car',
      hp: 3,
      fuel: 1,
      fault: true,
    };
    expect(raidProblem(ctx, riding)).toBe(
      'the party is in a vehicle: drive it to the rig, or leave it',
    );
  });

  it('goes in by night with the camp asleep, its vehicle parked', () => {
    const w = raiding();
    expect(raidOf(w)).toEqual({
      hideout: JACKALS,
      alert: 0,
      pool: 6,
      runnerAt: ctx.content.raids.runnerRound,
      ride: null,
    });
    expect(crawlOf(w)).toMatchObject({ site: JACKALS, level: 0, minutes: 0, fight: null });
    expect(w.log.at(-1)).toBe(
      "The party creeps into the Chrome Jackals' camp under cover of dark.",
    );
    expect(featuresOf(w, 'vehicle')).toHaveLength(1);
  });

  it('goes in by day with the camp awake, as many as were left, and no vehicle once it ran', () => {
    const w = byCamp({ night: false });
    w.hideouts = { [JACKALS]: { taken: false, defendersLeft: 4, ran: true } };
    expect(raidCamp(ctx, w)).toBeNull();
    expect(raidOf(w)).toMatchObject({ alert: 2, pool: 4, runnerAt: null });
    expect(w.log.at(-1)).toBe(
      "The party goes into the Chrome Jackals' camp by day, and the camp is awake.",
    );
  });
});

describe('going back into a camp', () => {
  it('finds the survivors back in their bunks and the cameras watching anew', () => {
    const w = raiding();
    const site = w.sites[JACKALS] as NonNullable<(typeof w.sites)[string]>;
    const spotted = ['0:3,3:camera', '0:4,4:trap'];
    w.sites[JACKALS] = { ...site, done: ['0:1,1:foes', '0:2,2:trap'], spotted };
    w.crawl = null;
    w.hideouts = { [JACKALS]: { taken: false, defendersLeft: 3, ran: false } };
    expect(raidCamp(ctx, w)).toBeNull();
    expect(w.sites[JACKALS]).toMatchObject({ done: ['0:2,2:trap'], spotted: ['0:4,4:trap'] });
    expect(raidOf(w).pool).toBe(3);
  });
});

describe('taking the vehicle', () => {
  it('needs the vehicle here, no foes, and lockpicks or tools', () => {
    expect(takeVehicle(ctx, byCamp(), s([]))).toBe('there’s no vehicle here to take');
    const away = raiding();
    expect(takeVehicle(ctx, away, s([]))).toBe('there’s no vehicle here to take');
    const fight = atVehicle();
    crawlOf(fight).fight = { key: null, foes: jackals.foes, sentry: null, rung: null, count: 1 };
    expect(takeVehicle(ctx, fight, s([]))).toBe('deal with the foes first');
    const bare = atVehicle({ ops: [operator('b', { skills: {} })] });
    expect(takeVehicle(ctx, bare, s([]))).toBe('starting it takes lockpicks or a tool kit');
    const gone = atVehicle();
    raidOf(gone).runnerAt = null;
    expect(takeVehicle(ctx, gone, s([]))).toBe('there’s no vehicle here to take');
  });

  it('takes a minute and rouses the camp when it won’t start', () => {
    const w = atVehicle();
    expect(takeVehicle(ctx, w, s([1, 1, 4]))).toBeNull();
    expect(w.log.slice(-2)).toEqual([
      'a can’t get the motorcycle started.',
      'The engine coughs and dies. The camp is stirring.',
    ]);
    expect([raidOf(w).alert, raidOf(w).ride, crawlOf(w).minutes]).toEqual([1, null, 1]);
  });

  it('starts it and takes the camp: its loot, experience, and the vehicle in bad shape', () => {
    const w = inRide([6, 6, 4, 2]);
    const v = ctx.data.vehicles.find((x) => x.id === 'motorcycle');
    expect(raidOf(w).ride).toEqual({
      model: 'motorcycle',
      hp: Math.ceil(((v?.hp as number) * 4) / 10),
      fuel: 2 * 2 * (ctx.content.fuel.tankUnits.small / ctx.content.travel.stepsPerDay),
      fault: true,
    });
    expect(raidOf(w).runnerAt).toBeNull();
    expect(w.hideouts[JACKALS]).toEqual({ taken: true, defendersLeft: 6, ran: false });
    expect(w.log).toContain('a gets the motorcycle started.');
    expect(w.log).toContain("The Chrome Jackals' camp is the party’s.");
    expect(w.log).toContain("The party earns 1 experience for taking the Chrome Jackals' camp.");
    expect(takeVehicle(ctx, w, s([]))).toBe('there’s no vehicle here to take');
  });

  it('holds the party to the vehicle while defenders are left', () => {
    const w = inRide();
    expect(stepCrew(ctx, w, s([]), 'forward')).toBe(
      'the party is in the vehicle: drive it to the rig, or leave it',
    );
    expect(lootCache(ctx, w, s([]))).toBe(
      'the party is in the vehicle: drive it to the rig, or leave it',
    );
    expect(leaveSite(ctx, w)).toBe('the party is in the vehicle: drive it to the rig, or leave it');
    raidOf(w).pool = 0;
    expect(leaveSite(ctx, w)).not.toBe(
      'the party is in the vehicle: drive it to the rig, or leave it',
    );
  });
});

describe('driving the vehicle to the rig', () => {
  it('weighs the way: road hexes, the fuel each takes, and the fuel there is', () => {
    expect(rideNeeds(ctx, raiding())).toBeNull();
    const w = inRide();
    const needs = rideNeeds(ctx, w);
    const burn = 2 * (ctx.content.fuel.tankUnits.small / ctx.content.travel.stepsPerDay);
    expect(needs).toEqual({
      path: [w.away?.rigAt],
      burn,
      need: burn,
      have: (raidOf(w).ride?.fuel as number) + (w.away?.fuel as number),
    });
    expect(driveProblem(ctx, raiding())).toBe('the party has no vehicle');
    crawlOf(w).fight = { key: null, foes: jackals.foes, sentry: null, rung: null, count: 1 };
    expect(driveProblem(ctx, w)).toBe('deal with the foes first');
  });

  it('won’t go farther than the fuel', () => {
    const w = inRide();
    (raidOf(w).ride as { fuel: number }).fuel = 0;
    (w.away as { fuel: number }).fuel = 0;
    expect(driveToRig(ctx, w, s([]))).toBe(
      'the vehicle has fuel for 0 hexes, and the rig is 1 away',
    );
  });

  it('drives it to the rig on its own tank, and it waits there to be sold', () => {
    const w = inRide([6, 6, 4, 2]);
    const rigAt = { ...(w.away?.rigAt as { col: number; row: number }) };
    const { fuel } = raidOf(w).ride as { fuel: number };
    const steps = w.steps;
    expect(driveToRig(ctx, w, s([]))).toBeNull();
    expect([w.crawl, w.away, w.position]).toEqual([null, null, rigAt]);
    const burn = 2 * (ctx.content.fuel.tankUnits.small / ctx.content.travel.stepsPerDay);
    expect(w.stash.vehicles).toEqual([
      { model: 'motorcycle', hp: 4, fuel: fuel - burn, fault: true },
    ]);
    expect(w.steps).toBe(steps + 1 + ctx.content.travel.roadSteps);
    expect(w.log).toContain(
      `The party drives the motorcycle to the rig at ${rigAt.col},${rigAt.row}.`,
    );
    expect(w.log.at(-1)).toBe('The party is back at the rig.');
  });

  it('tops the tank up from the party’s cans', () => {
    const w = inRide();
    (raidOf(w).ride as { fuel: number }).fuel = 0.25;
    const cans = w.away?.fuel as number;
    const burn = 2 * (ctx.content.fuel.tankUnits.small / ctx.content.travel.stepsPerDay);
    const spare = w.rig.spare;
    expect(driveToRig(ctx, w, s([]))).toBeNull();
    expect(w.stash.vehicles[0]?.fuel).toBe(0);
    expect(w.rig.spare).toBe(spare + cans - (burn - 0.25));
  });

  it('stops short when the way out ends the game', () => {
    const w = inRide();
    w.crew = w.crew.filter((o) => o.id === 'a');
    crawlOf(w).minutes = ctx.crawl.rules.minutesPerEighth;
    w.steps = 1;
    w.infected = ['a'];
    w.strain = { a: 100 };
    const ride = raidOf(w).ride as { fuel: number };
    const { fuel } = ride;
    expect(driveToRig(ctx, w, s([]))).toBeNull();
    expect(w.over).toBe(true);
    expect([w.stash.vehicles, ride.fuel]).toEqual([[], fuel]);
  });

  it('gets out of the camp with it as night falls, and drives on another day', () => {
    const w = inRide();
    w.steps = ctx.content.travel.stepsPerDay;
    expect(driveToRig(ctx, w, s([]))).toBeNull();
    expect(w.crawl).toBeNull();
    expect(w.away?.ride).toMatchObject({ model: 'motorcycle' });
    expect(w.log.at(-1)).toBe('The party gets the motorcycle out of the camp as night falls.');
  });
});

describe('leaving the vehicle', () => {
  it('walks out of the camp without it', () => {
    expect(leaveVehicle(ctx, raiding())).toBe('the party has no vehicle');
    const w = inRide();
    crawlOf(w).fight = { key: null, foes: jackals.foes, sentry: null, rung: null, count: 1 };
    expect(leaveVehicle(ctx, w)).toBe('deal with the foes first');
    crawlOf(w).fight = null;
    expect(leaveVehicle(ctx, w)).toBeNull();
    expect([w.crawl, w.stash.vehicles, w.away === null]).toEqual([null, [], false]);
    expect(w.log.at(-1)).toBe(
      "The party leaves the motorcycle and walks out of the Chrome Jackals' camp.",
    );
  });

  it('says nothing more when the way out ends the game', () => {
    const w = inRide();
    w.crew = w.crew.filter((o) => o.id === 'a');
    crawlOf(w).minutes = ctx.crawl.rules.minutesPerEighth;
    w.steps = 1;
    w.infected = ['a'];
    w.strain = { a: 100 };
    expect(leaveVehicle(ctx, w)).toBeNull();
    expect(w.log.at(-1)).toBe('The crew is lost in the wastes.');
  });
});

describe('a lead’s tools', () => {
  it('include the lead’s own', () => {
    expect(lead().inventory.map((i) => i.id)).toEqual(
      expect.arrayContaining(['lockpicks', 'kit-basic-tools']),
    );
  });
});
