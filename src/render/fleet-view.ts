// The kept vehicles in words (docs/rules-adaptation.md, Chrome Wastes: Kept vehicles): each one's
// state, its seats, and why a garage or the crew can't do something with it now.
import type { FleetVehicle, Operator, WastesWorld } from '../data/schemas/cwn/index.ts';
import { brokenDownOf, numberedName } from '../game/cwn/wastes/chassis.ts';
import {
  abandonProblem,
  driven,
  fleetStats,
  fleetTank,
  groupOf,
  rigFleet,
  theVehicle,
  towProblem,
} from '../game/cwn/wastes/fleet.ts';
import {
  fleetPrice,
  mendPrice,
  mendProblem,
  repairPrice,
  repairProblem,
  saleProblem,
} from '../game/cwn/wastes/fleet-garage.ts';
import { tenthDown } from '../game/cwn/wastes/fuel.ts';
import { fleetInFight, rigFights } from '../game/cwn/wastes/party-side.ts';
import { partyRides } from '../game/cwn/wastes/party.ts';
import { busy } from '../game/cwn/wastes/sites.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { sentence } from './job-view.ts';
import { goesWith } from './refit-rows.ts';

const list = new Intl.ListFormat('en', { type: 'conjunction' });

/** One of the crew who may take a seat in a vehicle. */
export interface SeatPick {
  id: string;
  name: string;
}

export interface FleetRow {
  key: string;
  uid: string;
  name: string;
  /** "Car · 21/30 HP · towed". */
  line: string;
  /** Its state, a line each: hit points, fuel, fault, where it is, and its seats. */
  text: string[];
  driver: string | null;
  riders: string[];
  /** The operators of its group, who may drive it or ride in it. */
  picks: SeatPick[];
  /** Why its seats can't change now, as a sentence, or null. */
  seats: string | null;
  /** Why no one can ride in it now beside the driver, or null. */
  ride: string | null;
  repair: { price: number; problem: string | null };
  mend: { price: number; problem: string | null };
  sell: { price: number; problem: string | null };
  leave: string | null;
  /** What goes with it when it's sold or left, as a warning, or null. */
  loses: string | null;
}

const said = (why: string | null): string | null => why && sentence(why);

/** Where a vehicle is, and how it moves. */
export function vehicleState(w: WastesWorld, v: FleetVehicle): string {
  if (v.hp === 0) return 'disabled';
  const out = v.uid === w.away?.vehicle;
  if (brokenDownOf(v)) return `broken down, ${out ? 'with the party' : 'towed'}`;
  if (out) return 'with the party';
  return driven(v) ? 'driven' : 'towed';
}

/** Its seats: who drives, who rides. */
function seatsText(w: WastesWorld, v: FleetVehicle): string {
  const name = (id: string) => (w.crew.find((o) => o.id === id) as Operator).name;
  if (!v.driver) return 'No one drives it: it’s towed behind the convoy.';
  if (brokenDownOf(v)) return `${name(v.driver)} drives it once it runs again.`;
  const riders = v.riders.map(name).join(', ');
  return `${name(v.driver)} drives${riders ? `, with ${riders} aboard` : ''}.`;
}

/** The crew's kept vehicles, with what each can have done to it now. */
export function fleetRows(ctx: WastesContext, w: WastesWorld): FleetRow[] {
  return w.fleet.map((v) => {
    const max = fleetStats(ctx, w, v).hp;
    const name = numberedName(ctx, w, v);
    const blocked = busy(w);
    const where =
      v.uid === w.away?.vehicle
        ? 'Out with the party.'
        : w.away
          ? 'With the parked rig.'
          : 'With the rig.';
    return {
      key: v.uid,
      uid: v.uid,
      name,
      line: `${name} · ${v.hp}/${max} HP · ${vehicleState(w, v)}`,
      text: [
        `${v.hp}/${max} HP${v.hp === 0 ? ': disabled until a garage repairs it' : ''}.`,
        `Fuel ${tenthDown(v.fuel).toFixed(1)}/${fleetTank(ctx, w, v)}${v.fault ? ', with a fault that burns double fuel' : ''}.`,
        ...(brokenDownOf(v)
          ? [
              'Broken down: a mod went a week without upkeep. It runs again once a tech keeps the mod up or it’s stripped.',
            ]
          : []),
        where,
        seatsText(w, v),
      ],
      driver: v.driver,
      riders: v.riders,
      picks: groupOf(w, v).map((o) => ({ id: o.id, name: o.name })),
      seats: said(blocked ?? (v.hp === 0 ? `${theVehicle(ctx, v)} is disabled` : null)),
      ride: v.driver ? null : said(`${theVehicle(ctx, v)} needs a driver first`),
      repair: { price: repairPrice(ctx, w, v), problem: said(repairProblem(ctx, w, v.uid)) },
      mend: { price: mendPrice(ctx, w, v), problem: said(mendProblem(ctx, w, v.uid)) },
      sell: { price: fleetPrice(ctx, w, v), problem: said(saleProblem(ctx, w, v.uid)) },
      leave: said(abandonProblem(w, v.uid)),
      loses: goesWith(ctx, w, v.uid),
    };
  });
}

/** The convoy in a line, for the map: the rig and its kept vehicles, and how many are towed. */
export function convoyLine(w: WastesWorld): string | null {
  const fleet = rigFleet(w);
  if (fleet.length === 0) return null;
  const towed = fleet.filter((v) => !driven(v)).length;
  const kept = `${fleet.length} kept vehicle${fleet.length === 1 ? '' : 's'}`;
  return `The rig and ${kept}${towed > 0 ? `, ${towed} towed` : ''}`;
}

/** Why the convoy can't move, as a sentence, or null. */
export const convoyProblem = (ctx: WastesContext, w: WastesWorld): string | null =>
  said(towProblem(ctx, w));

/** The crew's vehicles in a fight on the road, in a line, or null with none or the rig alone. */
export function fightVehicles(ctx: WastesContext, w: WastesWorld): string | null {
  const cars = fleetInFight(w).map((v) => theVehicle(ctx, v));
  if (cars.length === 0) return null;
  if (partyRides(w)) return `The party fights from ${cars[0] as string}.`;
  if (!rigFights(w)) return `The crew fights from ${list.format(cars)}.`;
  const all = ['the rig', ...cars];
  return `${list.format(all).replace(/^t/, 'T')} fight side by side.`;
}

/** What the crew fights from: "the rig", "the car", or "the vehicles". */
export function fightFrom(ctx: WastesContext, w: WastesWorld): string {
  const cars = fleetInFight(w);
  if (cars.length === 0) return 'the rig';
  const one = partyRides(w) || (!rigFights(w) && cars.length === 1);
  return one ? theVehicle(ctx, cars[0] as FleetVehicle) : 'the vehicles';
}
