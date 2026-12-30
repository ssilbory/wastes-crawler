// What a garage can do to the rig or a kept vehicle, a row each, with what picking it does
// (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 1.6.1, 2.8.2, 2.8.3, 3.9.4), and the vehicles
// the crew can pick to work on. Pure.
import type { Operator, WastesWorld } from '../data/schemas/cwn/index.ts';
import { modsOf } from '../game/cwn/vehicle-mods.ts';
import { roomOf } from '../game/cwn/vehicles.ts';
import { aceOffers, aceStripProblem } from '../game/cwn/wastes/ace-mod.ts';
import {
  aboardOf,
  fitOf,
  fitStats,
  hasVehicle,
  hostName,
  numberedName,
  hostOf,
  type VehicleRef,
} from '../game/cwn/wastes/chassis.ts';
import { garageHere, hostProblem, modOffers, rigStripProblem } from '../game/cwn/wastes/garage.ts';
import { busy } from '../game/cwn/wastes/sites.ts';
import { keptUp, modSlots } from '../game/cwn/wastes/upkeep.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { vehicleState } from './fleet-view.ts';
import { sentence } from './job-view.ts';
import { stripNote } from './mod-view.ts';
import { dollars } from './money-text.ts';
import type { Row } from './service-rows.ts';

export type GarageRow = Row<
  | { kind: 'strip' | 'build'; id: string; problem: string | null }
  | { kind: 'strip-ace' | 'ace'; problem: string | null }
>;

/** A vehicle the crew can pick to work on, and why it can't be worked on now, or null. */
export interface GarageTarget {
  ref: VehicleRef;
  /** "The rig", or "Car · towed". */
  name: string;
  problem: string | null;
}

/** The rig, then each kept vehicle by model and state, a number told apart those of one model. */
export function garageTargets(ctx: WastesContext, w: WastesWorld): GarageTarget[] {
  const kept = w.fleet.map((v) => ({
    ref: v.uid,
    name: `${numberedName(ctx, w, v)} · ${vehicleState(w, v)}`,
    problem: hostProblem(w, v.uid),
  }));
  return [{ ref: 'rig', name: 'The rig', problem: hostProblem(w, 'rig') }, ...kept];
}

/** Why the crew can't work on this vehicle now, wherever it is, or null. */
export const workProblem = (w: WastesWorld, ref: VehicleRef): string | null =>
  busy(w) ?? hostProblem(w, ref);

/** The same as a sentence, to say once over the garage's lists. */
export function garageReason(w: WastesWorld, ref: VehicleRef): string | null {
  const why = workProblem(w, ref);
  return why && sentence(why);
}

/** A vehicle's room for more with all that's fitted, in a line: "Power 3/5 · Mass 7/14 · Hardpoints 1/1". */
export function roomLine(ctx: WastesContext, w: WastesWorld, ref: VehicleRef): string {
  const { power, mass, guns } = roomOf(fitStats(ctx, fitOf(ctx, w, ref)));
  return `Power ${power.used}/${power.has} · Mass ${mass.used}/${mass.has} · Hardpoints ${guns.used}/${guns.has}`;
}

/** How a mod on a vehicle is kept up. */
function upkeepState(factory: boolean, days: number | null, kept: boolean): string {
  if (factory) return 'factory-fitted, no upkeep';
  if (days) return `not kept up for ${days} day${days > 1 ? 's' : ''}`;
  return kept ? 'kept up' : 'no one to keep it up';
}

/** Why an Ace Driver's free mod doesn't work now: its driver must be aboard (1.6.1; Sam's call). */
export function aceIdle(w: WastesWorld, ref: VehicleRef, id: string): string | null {
  const driver = w.crew.find((o) => o.id === id);
  if (!driver) return 'not working: its Ace Driver is gone';
  return aboardOf(w, ref).includes(id) ? null : `not working: ${driver.name} isn’t aboard`;
}

const aceState = (w: WastesWorld, ref: VehicleRef, id: string): string =>
  aceIdle(w, ref, id) ??
  `${(w.crew.find((o) => o.id === id) as Operator).name}’s free mod, no upkeep`;

/**
 * A vehicle's mods to strip, then, at a garage, the ones to build. A vehicle the crew no longer
 * has falls back to the rig.
 */
export function garageRows(
  ctx: WastesContext,
  w: WastesWorld,
  picked: VehicleRef = 'rig',
): GarageRow[] {
  const ref = hasVehicle(w, picked) ? picked : 'rig';
  const all = modsOf(ctx.data, ctx.rules.vehicles);
  const mod = (id: string) => all.find((m) => m.id === id);
  const kept = keptUp(ctx, w, ref);
  const note = stripNote(ctx, w);
  const strip = (problem: string | null) => (problem === null && note ? [note] : []);
  const said = workProblem(w, ref);
  const on = hostName(ctx, w, ref);
  const rows = modSlots(w, ref).map(({ id, factory, days }, i): GarageRow => {
    const name = mod(id)?.name ?? id;
    const state = upkeepState(factory, days, kept.has(`${i}`));
    const problem = rigStripProblem(ctx, w, id, ref);
    return {
      key: `on-${id}-${i}`,
      name,
      line: `On ${on}: ${name} · ${state}`,
      text: [state, mod(id)?.text ?? '', ...strip(problem)],
      does: { kind: 'strip', id, problem },
    };
  });
  const ace = hostOf(w, ref).ace;
  if (ace) {
    const name = mod(ace.mod)?.name ?? ace.mod;
    const state = aceState(w, ref, ace.driver);
    const problem = aceStripProblem(ctx, w, ref);
    rows.push({
      key: 'ace-fitted',
      name,
      line: `On ${on}: ${name} · ${state}`,
      text: [state, mod(ace.mod)?.text ?? '', ...strip(problem)],
      does: { kind: 'strip-ace', problem },
    });
  }
  if (!garageHere(ctx, w)) return rows;
  if (aceOffers(ctx, w, ref).length > 0)
    rows.push({
      key: 'ace',
      name: 'Ace Driver’s free mod',
      line: 'Build: an Ace Driver’s free mod',
      text: [],
      does: { kind: 'ace', problem: null },
    });
  return [
    ...rows,
    ...modOffers(ctx, w, ref).map((o): GarageRow => {
      const needs = `Fix-${o.mod.fix}/Drive-${o.mod.drive}`;
      return {
        key: `build-${o.mod.id}`,
        name: o.mod.name,
        line: `Build: ${o.mod.name} · ${dollars(o.dollars)}${o.problem && o.problem !== said ? ` · ${o.problem}` : ''}`,
        text: [
          `${needs} · ${o.components} components · ${o.days} days · ${dollars(o.dollars)}`,
          o.mod.text,
        ],
        does: { kind: 'build', id: o.mod.id, problem: o.problem },
      };
    }),
  ];
}
