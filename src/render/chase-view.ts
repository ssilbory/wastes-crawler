// The chase strip (Sam's call, phase 9d): the rig fleeing right along a road, each pursuer behind
// it by range band (src/rules/cwn/bands.ts), moved by the chase's dice (vendor/cwn-srd/ 2.6.2
// Vehicle Chases: those under the pace are lost, the rest catch up).
import type { Vehicle, WastesWorld } from '../data/schemas/cwn/index.ts';
import { onFoot, partyVehicle, walking } from '../game/cwn/wastes/party.ts';
import { fleetInFight } from '../game/cwn/wastes/party-side.ts';
import { encounterLine } from '../game/cwn/wastes/meetings.ts';
import type { ChaseResult } from '../game/cwn/wastes/road.ts';
import { rigDesign, type RigDesign, type WastesContext } from '../game/cwn/wastes/world.ts';
import type { Band } from '../rules/cwn/bands.ts';
import { catchesUp } from '../rules/cwn/vehicles.ts';
import { chaseArt, type ChaseArt } from './chase-art.ts';

/** Who is on the road before the dice: the rig, each pursuing vehicle, and how far. */
export interface ChaseScene {
  /** The crew's lead vehicle: the rig, or a party's kept vehicle. */
  rig: { name: string; art: ChaseArt };
  /** The crew's kept vehicles driving beside the rig (Kept vehicles). */
  convoy: { name: string; art: ChaseArt }[];
  pursuers: { vehicle: string; art: ChaseArt }[];
  band: Band;
  caught: boolean;
}

export type CarState = 'rig' | 'chasing' | 'caught' | 'lost';

export interface ChaseCar {
  key: string;
  label: string;
  art: ChaseArt;
  x: number;
  y: number;
  state: CarState;
  /** The pursuer's chase roll, once rolled. */
  roll: number | null;
}

export interface ChaseStrip {
  width: number;
  height: number;
  roadTop: number;
  roadBottom: number;
  /** The painted line between the lanes. */
  divider: number;
  cars: ChaseCar[];
  /** The chase in words, for the list under the strip. */
  lines: string[];
}

export const STRIP_WIDTH = 800;
export const STRIP_HEIGHT = 230;
const RIG_X = 640;
const LANES = [126, 192];
/** How far behind the rig each pursuer sits, in strip units. */
const GAP: Record<Exclude<CarState, 'rig'>, number> = { caught: 100, chasing: 210, lost: 470 };
const FAR_GAP = 360;
/** Each pursuer rides a little behind the one before. */
const STAGGER = 60;
/** The lost stay in sight at the left edge, falling behind. */
const LEFT = 50;
/** How far ahead of the rig each kept vehicle drives. */
const CONVOY_GAP = 70;

const vehicleArt = (ctx: WastesContext, id: string) => {
  // Rides and rig chassis are checked against the SRD's vehicles (src/data/cwn-check.ts).
  const v = ctx.data.vehicles.find((x) => x.id === id) as Vehicle;
  return { name: v.name, art: chaseArt(v) };
};

/** What the party drives on the map: its kept vehicle when out in one, else the rig. */
export function partyArt(ctx: WastesContext, w: WastesWorld): ChaseArt {
  const v = partyVehicle(w);
  return v ? vehicleArt(ctx, v.model).art : rigCar(ctx, rigDesign(ctx, w)).art;
}

/** The chase on the road now: a hostile encounter in vehicles with the crew's there, or null. */
export function chaseScene(ctx: WastesContext, w: WastesWorld): ChaseScene | null {
  const enc = w.encounter;
  if (!enc?.hostile || walking(w)) return null;
  const line = encounterLine(ctx, w, enc);
  if (!line.ride) return null;
  const ride = vehicleArt(ctx, line.ride.model);
  const cars = fleetInFight(w).map((v) => vehicleArt(ctx, v.model));
  if (onFoot(w) && cars.length === 0) return null;
  return {
    rig: onFoot(w) ? (cars[0] as ChaseScene['rig']) : rigCar(ctx, rigDesign(ctx, w)),
    convoy: onFoot(w) ? [] : cars,
    // A camp driven into fields its one vehicle.
    pursuers: Array.from({ length: enc.raid ? 1 : enc.count }, () => ({
      vehicle: ride.name,
      art: ride.art,
    })),
    band: enc.scouted ? 'far' : 'close',
    caught: enc.caught,
  };
}

export const rigCar = (ctx: WastesContext, design: RigDesign) => ({
  name: ctx.rules.vehicles.rig.name,
  art: vehicleArt(ctx, design.model).art,
});

/** A road skirmish's chase: the crew's own rig against every group's vehicles. */
export function roadScene(
  ctx: WastesContext,
  design: RigDesign,
  groups: readonly { ride: { model: string }; count: number }[],
  band: Band,
): ChaseScene {
  return {
    rig: rigCar(ctx, design),
    convoy: [],
    pursuers: groups.flatMap((g) => {
      const v = vehicleArt(ctx, g.ride.model);
      return Array.from({ length: g.count }, () => ({ vehicle: v.name, art: v.art }));
    }),
    band,
    caught: false,
  };
}

/** Lays out the strip: before the dice, or after them with each pursuer caught up or lost. */
export function chaseStrip(scene: ChaseScene, result: ChaseResult | null): ChaseStrip {
  const count = scene.pursuers.length;
  const numbered = new Map<string, number>();
  const cars: ChaseCar[] = [
    {
      key: 'rig',
      label: scene.rig.name,
      art: scene.rig.art,
      x: RIG_X,
      y: LANES[0] as number,
      state: 'rig',
      roll: null,
    },
    // The kept vehicles drive on ahead of the rig, by turns in each lane.
    ...scene.convoy.map((c, i) => ({
      key: `convoy-${i}`,
      label: c.name,
      art: c.art,
      x: Math.min(STRIP_WIDTH - LEFT, RIG_X + CONVOY_GAP * (i + 1)),
      y: LANES[(i + 1) % 2] as number,
      state: 'rig' as const,
      roll: null,
    })),
  ];
  const lines: string[] = [];
  if (result) lines.push(`${result.driver} floors it: a pace of ${result.pace}.`);
  for (let i = 0; i < count; i++) {
    const roll = result ? (result.rolls[i] as number) : null;
    const state: CarState =
      roll !== null
        ? catchesUp(roll, (result as ChaseResult).pace)
          ? 'caught'
          : 'lost'
        : scene.caught
          ? 'caught'
          : 'chasing';
    const gap = state === 'chasing' && scene.band === 'far' ? FAR_GAP : GAP[state];
    const p = scene.pursuers[i] as ChaseScene['pursuers'][number];
    // Numbered by kind, as the fight numbers them: Motorcycle 1, Motorcycle 2, Car 1.
    const n = (numbered.get(p.vehicle) ?? 0) + 1;
    numbered.set(p.vehicle, n);
    const label = `${p.vehicle} ${n}`;
    cars.push({
      key: `foe-${i}`,
      label,
      art: p.art,
      x: Math.max(LEFT, RIG_X - gap - i * STAGGER),
      y: LANES[(i + 1) % 2] as number,
      state,
      roll,
    });
    if (roll !== null) {
      lines.push(`${label} rolls ${roll}: ${state === 'caught' ? 'caught up' : 'lost'}.`);
    }
  }
  if (!result && !scene.caught) lines.push(`They are at ${scene.band} range.`);
  return {
    width: STRIP_WIDTH,
    height: STRIP_HEIGHT,
    roadTop: 86,
    roadBottom: 222,
    divider: 152,
    cars,
    lines,
  };
}
