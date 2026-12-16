// Getting away on the road (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Road fights):
// running from foes in vehicles (vendor/cwn-srd/ 2.6.2 Vehicle Chases), driving off from foes on
// foot under a parting volley, and mending the rig at camp (3.9.1, and the Disabled call).
import type { WastesEncounter, WastesWorld, Creature } from '../../../data/schemas/cwn/index.ts';
import {
  canRepairVehicle,
  catchesUp,
  chaseRoll,
  fieldFix,
  repairCost,
  repairPerDay,
} from '../../../rules/cwn/vehicles.ts';
import type { Rng } from '../../../rules/rng.ts';
import { bestAttack } from '../combat/ai.ts';
import { attack, isUp } from '../combat/attack.ts';
import { startBattle } from '../combat/round.ts';
import type { Combatant } from '../combat/types.ts';
import { vehicleStats } from '../vehicles.ts';
import { bringBackCrew } from './aftermath.ts';
import { bringBackPassengers } from './parting.ts';
import { viewOf } from './map.ts';
import { siteHere } from './sites.ts';
import { crewSide, footFoes, passengerSide } from './road-fight.ts';
import { addLog, rigStats, type WastesContext } from './world.ts';

const lineOf = (ctx: WastesContext, w: WastesWorld) =>
  viewOf(ctx.content, w.map).map.encounters[
    (w.encounter as NonNullable<WastesWorld['encounter']>).entry
  ] as WastesEncounter;

/** Why the rig can't get away now, if it can't. */
function stuck(w: WastesWorld): string | null {
  if (w.over) return 'the game is over';
  if (!w.encounter) return 'there is no one here';
  if (!w.encounter.hostile) return 'they mean no harm: drive on';
  if (w.encounter.caught) return 'they have the rig: fight';
  if (w.encounter.ambush === 'surprised') return 'they have the camp: fight';
  return w.rig.hp > 0 ? null : 'the rig is disabled';
}

/** A foe driver's skill: an SRD NPC's, or a creature's line's (8g). */
export const foeSkill = (ctx: WastesContext, e: { id: string }): number =>
  ctx.data.npcs.find((n) => n.id === e.id)?.skill ??
  (ctx.content.creatures.find((c) => c.id === e.id) as Creature).line.skill;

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
 * 2.6.2: the rig's best driver sets the pace with 2d6 + Drive + Dex + the rig's Speed; each foe
 * vehicle's driver rolls the same with their skill. All left behind: the rig gets away. Otherwise
 * those who caught up fight, with no more running. Gives the dice, or why the rig can't run.
 */
export function chase(ctx: WastesContext, w: WastesWorld, rng: Rng): ChaseResult | string {
  const why = stuck(w);
  if (why) return why;
  const e = lineOf(ctx, w);
  if (!e.ride) return 'they’re on foot: drive off';
  const enc = w.encounter as NonNullable<WastesWorld['encounter']>;
  const at = crewSide(ctx, w, 'close', true).find((c) => c.driving) as Combatant;
  const pace = chaseRoll(rng, at.skills.drive ?? null, at.dexModifier, rigStats(ctx, w).speed);
  const skill = foeSkill(ctx, e);
  const speed = vehicleStats(ctx.data, ctx.rules.vehicles, e.ride).speed;
  const rolls = Array.from({ length: enc.count }, () => chaseRoll(rng, skill, 0, speed));
  const caught = rolls.filter((r) => catchesUp(r, pace)).length;
  const result = { driver: at.name, pace, rolls };
  if (caught === 0) {
    w.encounter = null;
    addLog(w, `${at.name} floors it, and the rig leaves them behind.`);
    return result;
  }
  enc.count = caught;
  enc.caught = true;
  addLog(w, `${at.name} floors it, but ${caught} of them catch the rig.`);
  return result;
}

/**
 * Foes on foot can't chase, but each gets one shot at the rig as it pulls away. If that disables
 * it, the crew is thrown out (2.4.8.1, 2.4.8.2) and must fight on foot.
 */
export function driveOff(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const why = stuck(w);
  if (why) return why;
  const e = lineOf(ctx, w);
  if (e.ride) return 'they’re mounted: run';
  const enc = w.encounter as NonNullable<WastesWorld['encounter']>;
  const band = enc.scouted ? 'far' : 'close';
  const b = startBattle(rng, [
    ...crewSide(ctx, w, band, true),
    ...passengerSide(ctx, w, band, true),
    ...footFoes(ctx, e, enc.count, band),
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
  bringBackCrew(w, b, rng);
  bringBackPassengers(ctx, w, b, rng);
  if (w.over) {
    w.encounter = null;
    return null;
  }
  if (isUp(b.combatants[0] as Combatant)) {
    w.encounter = null;
    addLog(w, 'The rig drives off.');
  } else {
    enc.caught = true;
    addLog(w, 'The rig is stopped, and the crew must fight on foot.');
  }
  return null;
}

/** Whether the crew includes an Ace Driver or Roamer, who scrounge parts for free (3.9.1). */
const scrounger = (w: WastesWorld) =>
  w.crew.some((o) => o.foci.some((f) => f.id === 'ace-driver' || f.id === 'roamer'));

/** A Tool Rack or a workshop can get a disabled rig running (Chrome Wastes: Field fix). */
export const canFieldFix = (ctx: WastesContext, w: WastesWorld): boolean =>
  rigStats(ctx, w).services.includes('tool-rack') || siteHere(ctx, w)?.services.workshop != null;

/** A night's camp job on the rig (Sam's call, Camp): repair times this, and a field fix anywhere. */
export interface RigWork {
  times: number;
  fieldFix: boolean;
}

/**
 * A day at camp spent on the rig. Disabled: a day's work with a Tool Rack or at a workshop
 * brings it to 1 HP. Otherwise the best technician mends 1 + Fix + Drive HP (3.9.1), paying
 * $200 an HP in scrap unless a scrounger is aboard.
 */
export function repairRig(
  ctx: WastesContext,
  w: WastesWorld,
  work: RigWork = { times: 1, fieldFix: false },
): void {
  const stats = rigStats(ctx, w);
  if (w.rig.hp === 0) {
    if (!work.fieldFix && !canFieldFix(ctx, w)) return;
    w.rig.hp = fieldFix(w.rig.hp);
    addLog(w, 'The crew spends the day getting the rig running again.');
    return;
  }
  const skill = (o: WastesWorld['crew'][number], id: string) => o.skills[id] ?? null;
  const techs = w.crew.filter((o) => canRepairVehicle(skill(o, 'fix'), skill(o, 'drive')));
  const rate = Math.max(0, ...techs.map((o) => repairPerDay(skill(o, 'fix'), skill(o, 'drive'))));
  let hp = Math.min(stats.hp - w.rig.hp, rate * work.times);
  if (hp <= 0) return;
  let paid = 0;
  if (!scrounger(w)) {
    const per = Math.ceil(repairCost(1, false) / ctx.content.currency.scrap);
    hp = Math.min(hp, Math.floor(w.stash.scrap / per));
    paid = hp * per;
    w.stash.scrap -= paid;
  }
  if (hp === 0) {
    addLog(w, 'The rig needs scrap for parts.');
    return;
  }
  w.rig.hp += hp;
  addLog(w, `The crew mends ${hp} HP of the rig${paid > 0 ? ` with ${paid} scrap` : ''}.`);
}
