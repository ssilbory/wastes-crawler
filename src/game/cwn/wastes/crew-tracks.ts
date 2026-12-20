// What the world tracks for each operator in a Chrome Wastes crew: their bullets pooled in the
// rig (Sam's call, Ammo), Access, Effort, and cyber upkeep.
import type { Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { BULLETS } from '../combat/setup.ts';
import { accessOf } from '../hacking.ts';
import { effortMaxOf, isMage } from '../magic.ts';
import { isSummoner, summonEffortMaxOf } from '../summoning.ts';
import { operatorSheet } from '../sheet.ts';
import type { WastesContext } from './world.ts';

/** An operator's own bullets, taken out of their inventory for the rig's pool (Sam's call, Ammo). */
export function poolBullets(o: Operator): { operator: Operator; bullets: number } {
  const isBullets = (i: Operator['inventory'][number]) => i.kind === 'gear' && i.id === BULLETS;
  return {
    operator: { ...o, inventory: o.inventory.filter((i) => !isBullets(i)) },
    bullets: o.inventory.filter(isBullets).reduce((s, i) => s + i.quantity, 0),
  };
}

type CrewTracks = Pick<WastesWorld, 'access' | 'effort' | 'summonEffort' | 'cyberCare'>;

/** What the world tracks for operators new to the crew on this day: Access, Effort, cyber upkeep. */
export function crewTracks(ctx: WastesContext, crew: readonly Operator[], day: number): CrewTracks {
  const care = ctx.content.cyberCare;
  return {
    access: Object.fromEntries(crew.map((o) => [o.id, accessOf(ctx.data, ctx.rules, o)])),
    effort: Object.fromEntries(
      crew
        .filter(isMage)
        .map((o) => [
          o.id,
          effortMaxOf(ctx.data, o, operatorSheet(ctx.data, ctx.rules, o).modifiers, ctx.rules.mods),
        ]),
    ),
    summonEffort: Object.fromEntries(
      crew
        .filter(isSummoner)
        .map((o) => [
          o.id,
          summonEffortMaxOf(
            ctx.data,
            o,
            operatorSheet(ctx.data, ctx.rules, o).modifiers,
            ctx.rules.mods,
          ),
        ]),
    ),
    // 1.5.2: Wired's starting cyber is maintained for two months; other cyber for one.
    cyberCare: Object.fromEntries(
      crew.flatMap((o) =>
        o.cyber.map((c) => [
          `${o.id}:${c.id}`,
          {
            due: day + (o.edges.includes('wired') ? care.wiredFirstDays : care.intervalDays),
            malfunction: null,
          },
        ]),
      ),
    ),
  };
}
