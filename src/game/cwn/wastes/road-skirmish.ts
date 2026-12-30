// A road skirmish (Sam's calls, 2026-11-29; docs/rules-adaptation.md, Chrome Wastes: Road
// skirmish): a practice road fight on the Skirmish page. The crew rides a rig or car of their own
// design, with no budget, against foe vehicles from the wastes' road gangs or built by hand. It can
// open on a chase (vendor/cwn-srd/ 2.6.2) or go straight to the fight. Nothing is saved.
import type {
  Operator,
  WastesEncounter,
  WastesRide,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import type { Band } from '../../../rules/cwn/bands.ts';
import { catchesUp, chaseRoll } from '../../../rules/cwn/vehicles.ts';
import type { Rng } from '../../../rules/rng.ts';
import { startBattle } from '../combat/round.ts';
import { BULLETS } from '../combat/setup.ts';
import type { Battle, Combatant } from '../combat/types.ts';
import { vehicleStats } from '../vehicles.ts';
import { foeName, foeSkill } from './meetings.ts';
import { riders } from './road-fight.ts';
import { crewSide } from './party-side.ts';
import { type ChaseResult } from './road.ts';
import { quarteredSlack } from './strain.ts';
import { newWastesWorld, rigStats, rigTank, type RigDesign, type WastesContext } from './world.ts';

/** One group of foe vehicles: who rides, in what, and how many vehicles. */
export interface RoadFoes {
  kind: 'npc' | 'creature';
  id: string;
  ride: WastesRide;
  count: number;
}

/** The road gangs of every map's tables, as templates: each foe and ride once. */
export function roadGangs(ctx: WastesContext): { label: string; foes: RoadFoes }[] {
  const seen = new Set<string>();
  const out: { label: string; foes: RoadFoes }[] = [];
  for (const map of ctx.content.maps) {
    for (const e of map.encounters) {
      if (!e.ride || e.kind === 'machine') continue;
      const key = JSON.stringify([e.kind, e.id, e.ride]);
      if (seen.has(key)) continue;
      seen.add(key);
      const vehicle = vehicleStats(ctx.data, ctx.rules.vehicles, e.ride).name;
      out.push({
        label: `${foeName(ctx, e)} in a ${vehicle}${e.ride.weapons.length > 0 ? ' with guns' : ''}`,
        foes: { kind: e.kind, id: e.id, ride: e.ride, count: 1 },
      });
    }
  }
  return out;
}

/** The crew in their rig, as a game's crew would be, at full health, sharing their bullets. */
export function roadSkirmishWorld(
  ctx: WastesContext,
  operators: readonly Operator[],
  design: RigDesign,
  rng: Rng,
): WastesWorld {
  const w = newWastesWorld(ctx, operators.slice(0, 1), rng, true);
  w.crew = operators.map((o) => ({ ...o, hp: o.maxHp }));
  w.stash.bullets = operators
    .flatMap((o) => o.inventory)
    .filter((i) => i.kind === 'gear' && i.id === BULLETS)
    .reduce((s, i) => s + i.quantity, 0);
  w.rig.design = design;
  w.rig.mods = [];
  w.rig.factory = [];
  w.rig.hp = rigStats(ctx, w).hp;
  w.rig.fuel = Math.min(w.rig.fuel, rigTank(ctx, w));
  return w;
}

const lineOf = (g: RoadFoes): WastesEncounter => ({
  kind: g.kind,
  id: g.id,
  count: g.count,
  ride: g.ride,
  weight: 1,
  bullets: null,
  scrap: null,
  fuel: null,
});

/** The fight: the crew in the rig against every group's vehicles, each numbered apart. */
export function roadSkirmishBattle(
  ctx: WastesContext,
  w: WastesWorld,
  groups: readonly RoadFoes[],
  band: Band,
  rng: Rng,
): Battle {
  const foes: Combatant[] = [];
  const from = { car: 0, foe: 0 };
  for (const g of groups) {
    foes.push(...riders(ctx, lineOf(g), g.ride, g.count, band, { ...from }));
    from.car += g.count;
    from.foe += g.count * g.ride.crew;
  }
  return startBattle(rng, [...practiceSide(ctx, w, band), ...foes]);
}

/** The crew's side, whose System Strain takes no note of how the skirmish's rig would house them. */
function practiceSide(ctx: WastesContext, w: WastesWorld, band: Band): Combatant[] {
  const side = crewSide(ctx, w, band, true);
  for (const o of w.crew) {
    const c = side.find((x) => x.id === o.id) as Combatant;
    c.strain = { taken: 0, room: Math.max(0, quarteredSlack(ctx, w, o)) };
  }
  return side;
}

/**
 * The chase (2.6.2): the rig's best driver sets the pace; every foe vehicle rolls its driver's
 * skill plus its Speed. Gives the dice, and the groups that caught up, with how many of each.
 */
export function roadSkirmishChase(
  ctx: WastesContext,
  w: WastesWorld,
  groups: readonly RoadFoes[],
  rng: Rng,
): { result: ChaseResult; caught: RoadFoes[] } {
  const at = crewSide(ctx, w, 'close', true).find((c) => c.driving) as Combatant;
  const pace = chaseRoll(rng, at.skills.drive ?? null, at.dexModifier, rigStats(ctx, w).speed);
  const rolls: number[] = [];
  const caught: RoadFoes[] = [];
  for (const g of groups) {
    const speed = vehicleStats(ctx.data, ctx.rules.vehicles, g.ride).speed;
    let n = 0;
    for (let i = 0; i < g.count; i++) {
      const roll = chaseRoll(rng, foeSkill(ctx, g), 0, speed);
      rolls.push(roll);
      if (catchesUp(roll, pace)) n += 1;
    }
    if (n > 0) caught.push({ ...g, count: n });
  }
  return { result: { driver: at.name, pace, rolls }, caught };
}
