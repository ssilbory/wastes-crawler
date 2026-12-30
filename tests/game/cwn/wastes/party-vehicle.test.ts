import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import type { WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { lostRest } from '../../../../src/game/cwn/wastes/day.ts';
import { passBy } from '../../../../src/game/cwn/wastes/encounters.ts';
import { searchProblem } from '../../../../src/game/cwn/wastes/foot-search.ts';
import { footFuelMost, noRoomForFuel, shedFuel } from '../../../../src/game/cwn/wastes/fuel.ts';
import { raidProblem } from '../../../../src/game/cwn/crawl/raid-camp.ts';
import { exitCrawl } from '../../../../src/game/cwn/crawl/walk.ts';
import { rigBarred, waitForDark, waitProblem } from '../../../../src/game/cwn/wastes/hideouts.ts';
import { partyRides } from '../../../../src/game/cwn/wastes/party.ts';
import { beaten, nextFight } from '../../../../src/game/cwn/wastes/rig-fights.ts';
import { driveTo, step } from '../../../../src/game/cwn/wastes/travel.ts';
import { afterLoss, loseOperator } from '../../../../src/game/cwn/wastes/losses.ts';
import { putOff } from '../../../../src/game/cwn/wastes/parting.ts';
import { rejoinRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { siphonWreck } from '../../../../src/game/cwn/wastes/wrecks.ts';
import { byCamp, raiding } from '../crawl/raid-helpers.ts';
import { withGuard } from './guard-helpers.ts';
import { ctx, kept, operator } from './helpers.ts';
import { away, calm, crewOut, dice, splitCrew, thugs } from './split-helpers.ts';

const car = { model: 'car', hp: 30, fuel: 5, fault: false };

/** b and c out in the car, a at the rig. */
function inCar(): WastesWorld {
  const w = crewOut();
  w.fleet = [{ ...kept(car), driver: 'b' }];
  return splitCrew(['a'], { vehicle: 'vehicle-1', fuel: 4 }, w);
}

describe('a party out in a kept vehicle', () => {
  it('says its tank and the cans are full, as the convoy says its tanks are', () => {
    const w = inCar();
    expect(noRoomForFuel(calm, w)).toBe('the car’s tank and the jerrycans are full');
    const convoy = crewOut();
    expect(noRoomForFuel(calm, convoy)).toBe('the tank and the jerrycans are full');
    convoy.fleet = [kept(car)];
    expect(noRoomForFuel(calm, convoy)).toBe('the tanks and the jerrycans are full');
  });

  it('sleeps in it, unless it is disabled', () => {
    const w = inCar();
    expect(lostRest(calm, w)).toBeNull();
    (w.fleet[0] as WastesWorld['fleet'][number]).hp = 0;
    expect(lostRest(calm, w)).toBe('the party’s vehicle is disabled');
  });

  it('drives on past foes who mean no harm', () => {
    const w = inCar();
    w.encounter = { entry: 0, count: 1, hostile: false, scouted: false, caught: false };
    expect(passBy(calm, w, dice())).toBeNull();
    expect(w.log).toContain('The party drives on.');
  });

  it('can’t search, siphon, or wait for dark from its seats', () => {
    const w = inCar();
    const why = 'the party is in a vehicle: drive it to the rig, or leave it';
    expect([searchProblem(calm, w), siphonWreck(calm, w, dice())]).toEqual([
      null,
      'there’s no wreck to siphon here',
    ]);
    away(w).ride = { model: 'motorcycle', hp: 4, fuel: 0, fault: false };
    expect([searchProblem(calm, w), siphonWreck(calm, w, dice())]).toEqual([why, why]);
  });

  it('can drive into a known camp still held, and wait there for dark', () => {
    const w = byCamp();
    w.fleet = [{ ...kept(car), driver: 'b' }];
    away(w).vehicle = 'vehicle-1';
    const camp = { col: 16, row: 4 };
    expect(rigBarred(ctx, w, camp)).toBeNull();
    expect(waitProblem(ctx, w)).toBe('it’s already dark');
    away(w).ride = { model: 'motorcycle', hp: 4, fuel: 0, fault: false };
    expect(waitProblem(ctx, w)).toBe('the party is in a vehicle: drive it to the rig, or leave it');
  });

  it('comes back to the rig with it, its seats as they were', () => {
    const w = inCar();
    w.position = { ...away(w).rigAt };
    expect(rejoinRig(calm, w, dice())).toBeNull();
    expect(w.fleet).toMatchObject([{ uid: 'vehicle-1', driver: 'b', riders: ['c'] }]);
  });

  it('is lost with a party that never comes back', () => {
    const w = inCar();
    loseOperator(w, 'b');
    expect(w.fleet[0]).toMatchObject({ driver: null, riders: [] });
    loseOperator(w, 'c');
    expect(afterLoss(w)).toBe(false);
    expect([w.fleet, w.handover?.vehicle]).toEqual([[], 'car']);
  });
});

/** The shipped maps with nothing ever coming. */
const still: WastesContext = {
  ...ctx,
  content: {
    ...ctx.content,
    maps: ctx.content.maps.map((m) => ({
      ...m,
      encounterOdds: { road: 1e9, ordinary: 1e9, dangerous: 1e9 },
    })),
  },
};

/** The party in the car beside the Chrome Jackals' camp, a at the wheel and b aboard. */
function carAtCamp(opts: Parameters<typeof byCamp>[0] = {}): WastesWorld {
  const w = byCamp(opts);
  w.fleet = [{ ...kept(car), driver: 'a', riders: ['b'] }];
  away(w).vehicle = 'vehicle-1';
  return w;
}

describe('a party’s vehicle at a raider camp', () => {
  it('drives up to the camp, though the rig can’t', () => {
    const w = carAtCamp({ night: false });
    const camp = { ...w.position };
    w.position = { ...away(w).rigAt };
    expect(step(still, w, camp, dice())).toBeNull();
    expect(w.position).toEqual(camp);
    w.position = { ...away(w).rigAt };
    expect(driveTo(still, w, camp, dice())).toBeNull();
    expect(w.position).toEqual(camp);
    const rig = byCamp();
    rig.away = null;
    expect(rigBarred(ctx, rig, camp)).toBe(
      "travel won’t take the rig into the Chrome Jackals' camp: park it and go on foot, or drive in from beside it",
    );
  });

  it('waits there for dark, and the party raids on foot, still in the car after', () => {
    const w = carAtCamp({ night: false });
    expect(waitForDark(still, w)).toBeNull();
    expect(w.steps).toBe(ctx.content.raids.nightStep);
    expect(raidProblem(ctx, w)).toBeNull();
    const inside = raiding();
    inside.fleet = [{ ...kept(car), driver: 'a', riders: ['b'] }];
    away(inside).vehicle = 'vehicle-1';
    expect(exitCrawl(ctx, inside)).toBe(true);
    expect([partyRides(inside), away(inside).vehicle]).toEqual([true, 'vehicle-1']);
  });

  it('is lost with a party beaten in the camp, brought in by those at the rig', () => {
    const w = carAtCamp({ ops: [operator('a'), operator('b'), operator('c')] });
    w.fleet = [{ ...kept(car), driver: 'a', riders: ['b'] }, kept(car, 'vehicle-2')];
    away(w).stayed = ['c'];
    beaten(ctx, w, w.away, true, false);
    nextFight(still, w, dice());
    expect([w.away, w.fleet.map((v) => v.uid), w.handover?.vehicle]).toEqual([
      null,
      ['vehicle-2'],
      'car',
    ]);
  });
});

describe('a party on foot that shrinks', () => {
  it('drops the fuel it can no longer carry', () => {
    const w = splitCrew(['a'], { fuel: 4 });
    const most = footFuelMost(calm, w);
    away(w).fuel = most + 0.25;
    shedFuel(calm, w);
    expect(away(w).fuel).toBe(most);
    expect(w.log.at(-1)).toBe(`The party can carry only ${most} fuel now and leaves 0.2 behind.`);
    shedFuel(calm, w);
    expect(w.log).toHaveLength(w.log.length);
    shedFuel(calm, inCar());
    w.over = true;
    away(w).fuel = most + 1;
    shedFuel(calm, w);
    expect(away(w).fuel).toBe(most + 1);
  });

  it('drops fuel when a guard is let go', () => {
    const w = withGuard(splitCrew(['a', 'b']), 'g');
    away(w).fuel = footFuelMost(calm, w);
    expect(putOff(calm, w, 'g')).toBeNull();
    expect(away(w).fuel).toBe(footFuelMost(calm, w));
    const busy = withGuard(splitCrew(['a', 'b']), 'h');
    busy.encounter = thugs();
    expect(putOff(calm, busy, 'h')).toBe('deal with the encounter first');
  });
});

describe('a fight lost by the whole crew', () => {
  it('goes on when some of them got away in a vehicle', () => {
    const w = crewOut();
    beaten(calm, w, null, false, false, true);
    expect([w.over, w.log.at(-1)]).toEqual([
      false,
      'The fight is lost; those who got away come back for the rest.',
    ]);
  });
});
