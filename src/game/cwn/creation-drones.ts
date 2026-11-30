// Drones bought at creation (vendor/cwn-srd/ 1.7.5 starting gear, 1.6.2 Focus Gear Budgets):
// from the $500, as the one free item up to $1,000, or from Drone Pilot's budget. Gear marked @
// needs a Contact, and the budget can't buy what couldn't be bought otherwise (1.6.2).
import type { CwnData, DroneRules, GearBudget } from '../../data/schemas/cwn/index.ts';
import { fail, OK, type DroneChoice, type StepStatus } from './choices.ts';
import { droneStats, type DroneStats } from './drones.ts';
import type { HeldFocus } from './edges-foci.ts';
import { FREE_ITEM_LIMIT } from './gear.ts';

export interface CreationDrones {
  status: StepStatus;
  stats: DroneStats[];
  /** Dollars the drones take from the $500. */
  cash: number;
  /** Whether a drone is the free item. */
  free: boolean;
  /** Dollars spent of Drone Pilot's budget, and the budget itself. */
  budgetSpent: number;
  budget: number;
}

export function evaluateCreationDrones(
  data: CwnData,
  rules: DroneRules,
  drones: readonly DroneChoice[],
  foci: readonly HeldFocus[],
): CreationDrones {
  const budget = foci.some((f) => f.id === 'drone-pilot')
    ? (data['gear-budgets'].find((b) => b.level === 1) as GearBudget).drone
    : 0;
  const stats = drones.map((d) => droneStats(data, rules, d));
  let cash = 0;
  let budgetSpent = 0;
  let frees = 0;
  let problem: string | null = null;
  drones.forEach((d, i) => {
    const s = stats[i] as DroneStats;
    const [own] = s.problems;
    if (own) problem ??= `${s.name}: ${own}`;
    if (s.restricted) problem ??= `${s.name}: a mounted gun needs a Contact to buy`;
    if (d.paidBy === 'budget') budgetSpent += s.cost;
    else if (d.paidBy === 'cash') cash += s.cost;
    else {
      frees += 1;
      cash += s.extrasCost;
      if (s.cost - s.extrasCost > FREE_ITEM_LIMIT) {
        problem ??= `the free item can cost at most $${FREE_ITEM_LIMIT}`;
      }
    }
  });
  if (frees > 1) problem ??= 'only one drone can be the free item';
  if (budgetSpent > budget) {
    problem ??=
      budget === 0
        ? 'only a Drone Pilot has a drone budget'
        : `that's $${budgetSpent} of a $${budget} drone budget`;
  }
  return {
    status: problem ? fail(problem) : OK,
    stats,
    cash,
    free: frees > 0,
    budgetSpent,
    budget,
  };
}
