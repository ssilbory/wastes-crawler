// The crew's kept vehicles (docs/rules-adaptation.md, Chrome Wastes: Kept vehicles; vendor/cwn-srd/
// Cities_Without_Number_SRD_v1.0.txt 3.9.0): who drives and rides in each, towing, leaving one.
import type { FleetVehicle, Operator, Ride, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { overTow, towRoom } from '../../../rules/cwn/convoy.ts';
import type { VehicleStats } from '../vehicles.ts';
import {
  brokenDownOf,
  driven,
  fittedTankOf,
  hostStats,
  modelOf,
  ridersOf,
  seatsWith,
  theVehicle,
} from './chassis.ts';
import { onFoot, party, partyVehicle, rigCrew } from './party.ts';
import { busy } from './sites.ts';
import { addLog, type WastesContext } from './world.ts';

export { driven, modelOf, theVehicle };

/** Why a broken-down vehicle can't be driven (2.8.3). */
export const brokenText = (ctx: WastesContext, v: Pick<FleetVehicle, 'model'>): string =>
  `${theVehicle(ctx, v)} has broken down: a mod went a week without upkeep`;

/** Its name, the model's: "Car". */
export const fleetName = (ctx: WastesContext, v: Pick<FleetVehicle, 'model'>): string =>
  modelOf(ctx, v).name;

/** Its numbers (3.9.0), with its fittings, guns, and working mods (3.9.4). */
export const fleetStats = (ctx: WastesContext, w: WastesWorld, v: FleetVehicle): VehicleStats =>
  hostStats(ctx, w, v.uid);

/** Fuel a day of driving burns it: a tank for a vehicle its size (Sam's call, Fuel). */
export const fleetDaily = (ctx: WastesContext, v: Pick<FleetVehicle, 'model'>): number =>
  ctx.content.fuel.tankUnits[modelOf(ctx, v).size];

/** Its tank: a day of driving, or more with Supplementary Tanks (3.9.4), out of upkeep or not. */
export const fleetTank = (ctx: WastesContext, w: WastesWorld, v: FleetVehicle): number =>
  fittedTankOf(ctx, w, v.uid);

/** Its combatant id in a fight. */
export const fleetId = (v: Pick<FleetVehicle, 'uid'>): string => `fleet-${v.uid}`;

/** A uid no kept vehicle has. */
export function nextUid(w: Pick<WastesWorld, 'fleet'>): string {
  const n = w.fleet.map((v) => Number(v.uid.replace(/^\D*/, '')) || 0);
  return `vehicle-${Math.max(0, ...n) + 1}`;
}

/** A vehicle joins the fleet at the rig, with no driver: towed until it has one. */
export function addRide(w: WastesWorld, ride: Ride): FleetVehicle {
  const v: FleetVehicle = {
    ...ride,
    uid: nextUid(w),
    driver: null,
    riders: [],
    fittings: [],
    weapons: [],
    mods: [],
    backlog: {},
    factory: [],
  };
  w.fleet = [...w.fleet, v];
  return v;
}

/** The kept vehicles with the rig: all but the one a party is out in. */
export const rigFleet = (w: Pick<WastesWorld, 'away' | 'fleet'>): FleetVehicle[] =>
  w.fleet.filter((v) => v.uid !== w.away?.vehicle);

/** The kept vehicles with the group being played. */
export function fleetHere(w: WastesWorld): FleetVehicle[] {
  if (!onFoot(w)) return rigFleet(w);
  const v = partyVehicle(w);
  return v ? [v] : [];
}

/** Who can drive or ride a vehicle: the operators of its group. */
export const groupOf = (w: WastesWorld, v: FleetVehicle): Operator[] =>
  v.uid === w.away?.vehicle ? party(w) : rigCrew(w);

/** Operators of the rig's group given a seat in a kept vehicle there, broken down or not. */
const seatedAtRig = (w: Pick<WastesWorld, 'away' | 'fleet'>): Set<string> =>
  new Set(rigFleet(w).flatMap((v) => (v.driver ? [v.driver, ...v.riders] : [])));

/**
 * The rig's group riding in no kept vehicle, who can take the rig's wheel; those of a broken-down
 * one ride in the rig.
 */
export const rigHands = (w: Pick<WastesWorld, 'away' | 'crew' | 'fleet'>): Operator[] => {
  const seated = new Set(rigFleet(w).flatMap(ridersOf));
  return rigCrew(w).filter((o) => !seated.has(o.id));
};

/** How many kept vehicles with the rig are towed, and how many run under their own power. */
export function convoyTow(w: Pick<WastesWorld, 'away' | 'fleet'>): {
  towed: number;
  drivers: number;
} {
  const fleet = rigFleet(w);
  const drivers = fleet.filter(driven).length;
  return { towed: fleet.length - drivers, drivers };
}

/**
 * Why the convoy can't move, or null: no one at the rig's wheel, or more vehicles with no driver
 * than it can tow.
 */
export function towProblem(ctx: WastesContext, w: WastesWorld): string | null {
  if (onFoot(w)) return null;
  if (rigHands(w).length === 0)
    return 'no one is at the rig’s wheel: take someone out of a kept vehicle';
  const { towed, drivers } = convoyTow(w);
  if (overTow(towed, drivers) === 0) return null;
  const broken = rigFleet(w).some(brokenDownOf);
  const why = broken ? 'have no driver or have broken down' : 'have no driver';
  return `${towed} vehicles ${why} and the convoy can tow ${towRoom(drivers)}: give one a driver, leave one behind, or sell one at a garage`;
}

/** Takes an operator out of every kept vehicle's seats; one who drove leaves it towed. */
export function unseat(w: Pick<WastesWorld, 'fleet'>, id: string): void {
  w.fleet = w.fleet.map((v) =>
    v.driver === id
      ? { ...v, driver: null, riders: [] }
      : { ...v, riders: v.riders.filter((r) => r !== id) },
  );
}

/** A vehicle at 0 HP is disabled like the rig: no one drives or rides it until it's repaired. */
export function disable(w: Pick<WastesWorld, 'fleet'>, uid: string): void {
  w.fleet = w.fleet.map((v) => (v.uid === uid ? { ...v, hp: 0, driver: null, riders: [] } : v));
}

const find = (w: Pick<WastesWorld, 'fleet'>, uid: string) => w.fleet.find((v) => v.uid === uid);

/** Why the seats can't change this way, or null: who, the vehicle's room, and one for the rig. */
function seatProblem(
  ctx: WastesContext,
  w: WastesWorld,
  v: FleetVehicle | undefined,
  driver: string | null,
  riders: readonly string[],
): string | null {
  const why = busy(w);
  if (why) return why;
  if (!v) return 'there’s no such vehicle';
  if (v.hp === 0) return `${theVehicle(ctx, v)} is disabled: a garage repairs it`;
  if (!driver && v.uid === w.away?.vehicle) return 'the party needs someone at the wheel';
  if (!driver) return riders.length > 0 ? `${theVehicle(ctx, v)} needs a driver first` : null;
  const group = groupOf(w, v);
  const seats = [driver, ...riders];
  if (new Set(seats).size !== seats.length || seats.some((id) => !group.some((o) => o.id === id)))
    return 'pick operators who are with it';
  const crew = seatsWith(ctx, w, v.uid, seats);
  // A lapsed mod can leave more seated than fit, so a change that adds no one is always allowed.
  const adds = seats.some((id) => id !== v.driver && !v.riders.includes(id));
  if (adds && seats.length > crew) return `${theVehicle(ctx, v)} seats ${crew}`;
  if (v.uid === w.away?.vehicle) return null;
  // 3.9.0: someone has to stay at the rig's wheel.
  const others = seatedAtRig({ ...w, fleet: w.fleet.filter((x) => x.uid !== v.uid) });
  const left = group.filter((o) => !others.has(o.id) && !seats.includes(o.id));
  return left.length > 0 ? null : 'someone has to drive the rig';
}

/** Why this driver can't take this vehicle now, or null; null takes its driver and riders out. */
export const driverProblem = (
  ctx: WastesContext,
  w: WastesWorld,
  uid: string,
  driver: string | null,
): string | null => {
  const v = find(w, uid);
  const riders = driver ? (v?.riders.filter((r) => r !== driver) ?? []) : [];
  return seatProblem(ctx, w, v, driver, riders);
};

/** Why these riders can't ride in this vehicle now, or null. */
export const ridersProblem = (
  ctx: WastesContext,
  w: WastesWorld,
  uid: string,
  riders: readonly string[],
): string | null => {
  const v = find(w, uid);
  return seatProblem(ctx, w, v, v?.driver ?? null, riders);
};

/** Seats a vehicle's driver and riders, taking each out of any other seat first. */
export function seat(
  w: Pick<WastesWorld, 'fleet'>,
  uid: string,
  driver: string | null,
  riders: readonly string[],
): void {
  for (const id of driver ? [driver, ...riders] : []) {
    const v = find(w, uid) as FleetVehicle;
    if (v.driver !== id && !v.riders.includes(id)) unseat(w, id);
  }
  w.fleet = w.fleet.map((v) =>
    v.uid === uid ? { ...v, driver, riders: driver ? [...riders] : [] } : v,
  );
}

const named = (w: WastesWorld, id: string) => (w.crew.find((o) => o.id === id) as Operator).name;

/** Puts an operator at a vehicle's wheel, or no one: with no driver it's towed. */
export function assignDriver(
  ctx: WastesContext,
  w: WastesWorld,
  uid: string,
  driver: string | null,
): string | null {
  const why = driverProblem(ctx, w, uid, driver);
  if (why) return why;
  const v = find(w, uid) as FleetVehicle;
  seat(w, uid, driver, driver ? v.riders.filter((r) => r !== driver) : []);
  const it = theVehicle(ctx, v);
  addLog(w, driver ? `${named(w, driver)} drives ${it}.` : `No one drives ${it}: it’s towed.`);
  return null;
}

/** Puts these operators in a vehicle beside its driver. */
export function setRiders(
  ctx: WastesContext,
  w: WastesWorld,
  uid: string,
  riders: readonly string[],
): string | null {
  const why = ridersProblem(ctx, w, uid, riders);
  if (why) return why;
  const v = find(w, uid) as FleetVehicle;
  seat(w, uid, v.driver, riders);
  const who = riders.map((id) => named(w, id)).join(', ');
  const verb = riders.length > 1 ? 'ride' : 'rides';
  addLog(w, `${who || 'No one'} ${verb} in ${theVehicle(ctx, v)}.`);
  return null;
}

/** Why the crew can't leave this vehicle behind now, or null: it goes from its own hex. */
export function abandonProblem(w: WastesWorld, uid: string): string | null {
  const why = busy(w);
  if (why) return why;
  const v = find(w, uid);
  if (!v) return 'there’s no such vehicle';
  const here = fleetHere(w).includes(v);
  return here ? null : 'it’s with the rig: go back to it first';
}

/** Leaves a kept vehicle where it stands, for good; a party out in it goes on on foot. */
export function abandonVehicle(ctx: WastesContext, w: WastesWorld, uid: string): string | null {
  const why = abandonProblem(w, uid);
  if (why) return why;
  const v = find(w, uid) as FleetVehicle;
  w.fleet = w.fleet.filter((x) => x.uid !== uid);
  if (w.away?.vehicle === uid) w.away.vehicle = null;
  addLog(w, `The crew leaves ${theVehicle(ctx, v)} behind.`);
  return null;
}
