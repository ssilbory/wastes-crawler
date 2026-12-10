// Building the rig at the start of a game (Sam's calls, docs/rules-adaptation.md, Chrome Wastes:
// The rig): a ground chassis from the allowed models, with fittings (3.9.2) and mounted guns
// (3.9.3), on the game's rig budget plus whatever the operators chip in from their own cash.
import type { Operator } from '../../../data/schemas/cwn/index.ts';
import { vehicleStats, type VehicleStats } from '../vehicles.ts';
import type { RigDesign, WastesContext } from './world.ts';

/** What the crew can spend on the rig: the budget, and every operator's cash. */
export function rigBudget(ctx: WastesContext, crew: readonly Operator[]): number {
  return ctx.rules.vehicles.rigBudget.dollars + crew.reduce((t, o) => t + o.cash, 0);
}

export interface RigCheck {
  stats: VehicleStats;
  /** What the crew pays from its own cash, past the budget. */
  chipIn: number;
  problem: string | null;
}

/**
 * The rig's numbers, its cost to the crew, and why it can't be built, if it can't. With an
 * unlimited budget (Sam's call, 2026-12-09) it is built as a road skirmish's is, and the crew
 * pays nothing.
 */
export function checkRig(
  ctx: WastesContext,
  design: RigDesign,
  crew: readonly Operator[],
  unlimited = false,
): RigCheck {
  const built = checkBuild(ctx, design);
  if (unlimited) return { stats: built.stats, chipIn: 0, problem: built.problem };
  const budget = ctx.rules.vehicles.rigBudget;
  const chipIn = Math.max(0, built.stats.cost - budget.dollars);
  const problem =
    built.problem ??
    (built.stats.cost > rigBudget(ctx, crew)
      ? `that costs $${built.stats.cost}; the crew has $${rigBudget(ctx, crew)}`
      : null);
  return { stats: built.stats, chipIn, problem };
}

/** A vehicle with no budget (a road skirmish): an allowed chassis, within the SRD's limits. */
export function checkBuild(
  ctx: WastesContext,
  design: RigDesign,
  models: readonly string[] = ctx.rules.vehicles.rigBudget.models,
): { stats: VehicleStats; problem: string | null } {
  const stats = vehicleStats(ctx.data, ctx.rules.vehicles, design);
  const problem = !models.includes(design.model)
    ? `it can't be built on that`
    : (stats.problems[0] ?? null);
  return { stats, problem };
}

/** The crew after paying past the budget: from each operator's cash in turn. */
export function chipIn(crew: readonly Operator[], dollars: number): Operator[] {
  let owed = dollars;
  return crew.map((o) => {
    const paid = Math.min(o.cash, owed);
    owed -= paid;
    return { ...o, cash: o.cash - paid };
  });
}
