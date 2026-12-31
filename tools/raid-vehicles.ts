// What pnpm vehicle-raids drives into the camps: the stock rig with fittings and guns changed as a
// garage could (Refits), and kept vehicles with some of the crew aboard.
import type { FleetVehicle, WastesWorld } from '../src/data/schemas/cwn/index.ts';
import {
  fitOf,
  fitStats,
  hostStats,
  loadoutOf,
  setLoadout,
} from '../src/game/cwn/wastes/chassis.ts';
import { dropLast } from '../src/game/cwn/wastes/fit.ts';
import type { WastesContext } from '../src/game/cwn/wastes/world.ts';

/** A kept vehicle to bring: its model, how many ride in it with its driver, and its guns. */
export interface CarPlan {
  model: string;
  aboard: number;
  weapons: string[];
}

export interface VehiclePlan {
  /** Fittings off the stock rig, then on. */
  drop: string[];
  fit: string[];
  /** The rig's guns, in place of the stock ones; null leaves them. */
  guns: string[] | null;
  cars: CarPlan[];
}

/** The rigs --compare sets side by side: the stock one, and it refitted (Refits). */
export const RIGS: readonly { name: string; drop: string; fit: string }[] = [
  { name: 'Stock', drop: '', fit: '' },
  { name: 'Armor Plating', drop: 'living-quarters', fit: 'armor-plating' },
  { name: 'Extra Durability', drop: 'living-quarters', fit: 'extra-durability' },
  {
    name: 'Both',
    drop: 'living-quarters,offroad-package',
    fit: 'armor-plating,extra-durability',
  },
];

const ids = (list: string) => list.split(',').filter(Boolean);

/** Reads the options: ids with commas between, and cars as "car", "car:3", or "car:3:rifle+rifle". */
export function vehiclePlan(opts: {
  drop: string;
  fit: string;
  guns: string | null;
  cars: string;
}): VehiclePlan {
  return {
    drop: ids(opts.drop),
    fit: ids(opts.fit),
    guns: opts.guns === null ? null : ids(opts.guns),
    cars: ids(opts.cars).map((car) => {
      const [model = '', aboard = '1', weapons = ''] = car.split(':');
      return { model, aboard: Number(aboard), weapons: weapons.split('+').filter(Boolean) };
    }),
  };
}

function check(problems: readonly string[], what: string): void {
  if (problems.length > 0) throw new Error(`${what}: ${problems.join('; ')}`);
}

/** Refits the rig and hands out the cars, at full hit points and fuel; throws if anything doesn't fit. */
export function readyVehicles(ctx: WastesContext, w: WastesWorld, plan: VehiclePlan): void {
  const now = loadoutOf(ctx, w);
  let fittings = [...now.fittings];
  for (const id of plan.drop) {
    if (!fittings.includes(id)) throw new Error(`the rig has no ${id} to drop`);
    fittings = dropLast(fittings, id);
  }
  setLoadout(ctx, w, 'rig', {
    fittings: [...fittings, ...plan.fit],
    weapons: plan.guns ?? now.weapons,
  });
  check(fitStats(ctx, fitOf(ctx, w, 'rig')).problems, 'the rig');
  w.rig.hp = hostStats(ctx, w, 'rig').hp;
  // The best driver keeps the rig's wheel, and the next best take the cars'.
  const drivers = w.crew
    .map((o) => ({ id: o.id, drive: o.skills.drive ?? -1 }))
    .sort((a, z) => z.drive - a.drive)
    .map((o) => o.id)
    .slice(1);
  const riders = [...drivers].reverse();
  const wheels = drivers.splice(0, plan.cars.length);
  w.fleet = plan.cars.map(({ model, aboard, weapons }, i): FleetVehicle => {
    const free = riders.filter((id) => !wheels.includes(id));
    const mates = free.slice(0, aboard - 1);
    riders.splice(0, riders.length, ...free.slice(aboard - 1));
    const driver = wheels[i];
    if (!driver || mates.length < aboard - 1) throw new Error(`${model}: too few crew to drive it`);
    const car = { model, fittings: [], weapons, mods: [] };
    const stats = fitStats(ctx, car);
    check(stats.problems, model);
    if (aboard > stats.crew) throw new Error(`${model}: it seats ${stats.crew}, not ${aboard}`);
    return {
      ...car,
      uid: `vehicle-${i + 1}`,
      hp: stats.hp,
      fuel: stats.tankDays,
      fault: false,
      driver,
      riders: mates,
      backlog: {},
      factory: [],
    };
  });
  // Everyone left has to fit in the rig as refitted.
  const inRig = w.crew.length - plan.cars.reduce((n, c) => n + c.aboard, 0);
  const seats = hostStats(ctx, w, 'rig').crew;
  if (inRig > seats) throw new Error(`the rig seats ${seats}, not ${inRig}`);
}
