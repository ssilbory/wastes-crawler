// Getting away on the road (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Road fights):
// running from foes in vehicles (vendor/cwn-srd/ 2.6.2 Vehicle Chases), and driving off from foes
// on foot under a parting volley.
import type { WastesEncounter, WastesWorld } from '../../../data/schemas/cwn/index.ts';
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
import { viewOf } from './map.ts';
import { onFoot, present } from './party.ts';
import { foeSkill } from './meetings.ts';
import { defendersFell, nextFight } from './rig-fights.ts';
import { crewSide, footFoes, guardSide, passengerSide } from './road-fight.ts';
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
  if (onFoot(w)) return 'the rig is parked out of reach: fight on foot';
  if (w.encounter.caught) return 'they have the rig: fight';
  if (w.encounter.ambush === 'surprised') return 'they have the camp: fight';
  return w.rig.hp > 0 ? null : 'the rig is disabled';
}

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
    nextFight(ctx, w, rng);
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
    ...guardSide(ctx, w, band, true),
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
  if (b.combatants.some(hired)) enc.guarded = true;
  bringBackCrew(w, b, rng);
  bringBackPassengers(ctx, w, b, rng);
  if (w.over) {
    w.encounter = null;
    return null;
  }
  if (isUp(b.combatants[0] as Combatant)) {
    w.encounter = null;
    addLog(w, 'The rig drives off.');
    nextFight(ctx, w, rng);
  } else if (present(w).length === 0) {
    defendersFell(ctx, w, enc);
    nextFight(ctx, w, rng);
  } else {
    enc.caught = true;
    addLog(w, 'The rig is stopped, and the crew must fight on foot.');
  }
  return null;
}
