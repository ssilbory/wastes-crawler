// Getting away on the road (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Road fights):
// running from foes in vehicles (vendor/cwn-srd/ 2.6.2 Vehicle Chases), and driving off from foes
// on foot under a parting volley.
import type { WastesRoadLine, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { catchesUp, chaseRoll } from '../../../rules/cwn/vehicles.ts';
import type { Rng } from '../../../rules/rng.ts';
import { bestAttack } from '../combat/ai.ts';
import { attack, isUp } from '../combat/attack.ts';
import { startBattle } from '../combat/round.ts';
import type { Combatant } from '../combat/types.ts';
import { vehicleStats } from '../vehicles.ts';
import { hired } from '../combat/harm.ts';
import { bringBackCrew } from './aftermath.ts';
import { bringBackPassengers } from './parting.ts';
import { groupFoes } from './groups.ts';
import { partyRides, partyVehicle, present, walking } from './party.ts';
import { encounterLine, foeSkill } from './meetings.ts';
import { defendersFell, nextFight } from './rig-fights.ts';
import { crewSide, groupRides, guardSide, passengerSide, RIG, rigFights } from './party-side.ts';
import { slowest } from '../../../rules/cwn/convoy.ts';
import { brokenText } from './fleet.ts';
import { addLog, type WastesContext } from './world.ts';

const lineOf = (ctx: WastesContext, w: WastesWorld): WastesRoadLine =>
  encounterLine(ctx, w, w.encounter as NonNullable<WastesWorld['encounter']>);

/** Why the rig, or a party's kept vehicle, can't get away now, if it can't. */
function stuck(ctx: WastesContext, w: WastesWorld): string | null {
  if (w.over) return 'the game is over';
  if (!w.encounter) return 'there is no one here';
  if (!w.encounter.hostile) return 'they mean no harm: drive on';
  if (walking(w)) return 'the rig is parked out of reach: fight on foot';
  if (w.encounter.caught) return 'they have the rig: fight';
  if (w.encounter.ambush === 'surprised') return 'they have the camp: fight';
  const v = partyVehicle(w);
  if (v && partyRides(w)) {
    if (groupRides(w)) return null;
    return v.hp > 0 ? brokenText(ctx, v) : 'the party’s vehicle is disabled';
  }
  if (w.rig.hp === 0) return 'the rig is disabled';
  return rigFights(w) ? null : 'no one is at the rig’s wheel: fight';
}

/** The crew's vehicles in a fight, the rig first. */
const vehiclesOf = (side: readonly Combatant[]): Combatant[] =>
  side.filter((c) => c.kind === 'vehicle' && c.side === 'party');

/** A chase's dice (2.6.2), for the chase screen: who drove, the pace, and each pursuer's roll. */
export interface ChaseResult {
  driver: string;
  pace: number;
  rolls: number[];
}

/** Runs from foes in vehicles (see chase), saying why it can't. */
export function run(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const r = chase(ctx, w, rng);
  return typeof r === 'string' ? r : null;
}

/**
 * 2.6.2: the driver of the convoy's slowest vehicle (Kept vehicles), the rig's best driver when it
 * runs alone, sets the pace with 2d6 + Drive + Dex + its Speed; each foe vehicle's driver rolls
 * the same with their skill. All left behind: the crew gets away. Otherwise those who caught up
 * fight, with no more running. Gives the dice, or why the crew can't run.
 */
export function chase(ctx: WastesContext, w: WastesWorld, rng: Rng): ChaseResult | string {
  const why = stuck(ctx, w);
  if (why) return why;
  const e = lineOf(ctx, w);
  if (!e.ride) return 'they’re on foot: drive off';
  const enc = w.encounter as NonNullable<WastesWorld['encounter']>;
  const side = crewSide(ctx, w, 'close', true);
  const cars = vehiclesOf(side);
  const car = cars[slowest(cars.map((c) => c.speed))] as Combatant;
  const at = side.find((c) => c.driving && c.aboard === car.id) as Combatant;
  const pace = chaseRoll(rng, at.skills.drive ?? null, at.dexModifier, car.speed);
  const them = cars.length > 1 ? 'the convoy' : car.id === RIG ? 'the rig' : `the ${car.name}`;
  const skill = foeSkill(ctx, e);
  const speed = vehicleStats(ctx.data, ctx.rules.vehicles, e.ride).speed;
  const rolls = Array.from({ length: enc.count }, () => chaseRoll(rng, skill, 0, speed));
  const caught = rolls.filter((r) => catchesUp(r, pace)).length;
  const result = { driver: at.name, pace, rolls };
  if (caught === 0) {
    w.encounter = null;
    addLog(w, `${at.name} floors it, and ${them.toLowerCase()} leaves them behind.`);
    nextFight(ctx, w, rng);
    return result;
  }
  enc.count = caught;
  enc.caught = true;
  addLog(w, `${at.name} floors it, but ${caught} of them catch ${them.toLowerCase()}.`);
  return result;
}

/**
 * Foes on foot can't chase, but each gets one shot at the rig as it pulls away. If that disables
 * it, the crew is thrown out (2.4.8.1, 2.4.8.2) and must fight on foot.
 */
export function driveOff(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const why = stuck(ctx, w);
  if (why) return why;
  const e = lineOf(ctx, w);
  if (e.ride) return 'they’re mounted: run';
  const enc = w.encounter as NonNullable<WastesWorld['encounter']>;
  const band = enc.scouted ? 'far' : 'close';
  const b = startBattle(rng, [
    ...crewSide(ctx, w, band, true),
    ...guardSide(ctx, w, band, true),
    ...passengerSide(ctx, w, band, true),
    ...groupFoes(ctx, e, enc, band),
  ]);
  b.log = [];
  for (const foe of b.combatants.filter((c) => c.side === 'enemy')) {
    const shot = bestAttack(b, foe);
    if (shot?.kind === 'attack') {
      const target = b.combatants.find((c) => c.id === shot.target) as Combatant;
      attack(b, rng, foe, foe.weapons[shot.weapon] as Combatant['weapons'][number], target);
    }
  }
  for (const line of b.log) addLog(w, line);
  if (b.combatants.some(hired)) enc.guarded = true;
  bringBackCrew(w, b, rng);
  bringBackPassengers(ctx, w, b, rng);
  if (w.over) {
    w.encounter = null;
    return null;
  }
  const down = vehiclesOf(b.combatants).find((c) => !isUp(c));
  if (!down) {
    w.encounter = null;
    addLog(w, partyRides(w) ? 'The party drives off.' : 'The rig drives off.');
    nextFight(ctx, w, rng);
  } else if (present(w).length === 0) {
    defendersFell(ctx, w, enc);
    nextFight(ctx, w, rng);
  } else {
    enc.caught = true;
    const name = down.id === RIG ? 'rig' : down.name.toLowerCase();
    addLog(w, `The ${name} is stopped, and the crew must fight on foot.`);
  }
  return null;
}
