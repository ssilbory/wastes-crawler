// Vehicles bought at creation (vendor/cwn-srd/ 1.7.5, 1.6.2): from the $500, as the one free
// item up to $1,000, or from Ace Driver's or Roamer's vehicle budget. Gear marked @ needs a Contact.
import type { CwnData, GearBudget, VehicleRules } from '../../data/schemas/cwn/index.ts';
import { fail, OK, type StepStatus, type VehicleChoice } from './choices.ts';
import type { HeldFocus } from './edges-foci.ts';
import { FREE_ITEM_LIMIT } from './gear.ts';
import { vehicleStats, type VehicleStats } from './vehicles.ts';

export interface CreationVehicles {
  status: StepStatus;
  stats: VehicleStats[];
  cash: number;
  free: boolean;
  budgetSpent: number;
  budget: number;
}

export function evaluateCreationVehicles(
  data: CwnData,
  rules: VehicleRules,
  vehicles: readonly VehicleChoice[],
  foci: readonly HeldFocus[],
  droneIsFree: boolean,
): CreationVehicles {
  const budget = foci.some((f) => f.id === 'ace-driver' || f.id === 'roamer')
    ? (data['gear-budgets'].find((b) => b.level === 1) as GearBudget).vehicle
    : 0;
  const stats = vehicles.map((v) => vehicleStats(data, rules, v));
  let cash = 0;
  let budgetSpent = 0;
  let frees = droneIsFree ? 1 : 0;
  let problem: string | null = null;
  vehicles.forEach((v, i) => {
    const s = stats[i] as VehicleStats;
    const [own] = s.problems;
    if (own) problem ??= `${s.name}: ${own}`;
    if (s.restricted) problem ??= `${s.name}: it or a mounted gun needs a Contact to buy`;
    if (v.paidBy === 'budget') budgetSpent += s.cost;
    else if (v.paidBy === 'cash') cash += s.cost;
    else {
      frees += 1;
      cash += s.extrasCost;
      if (s.cost - s.extrasCost > FREE_ITEM_LIMIT) {
        problem ??= `the free item can cost at most $${FREE_ITEM_LIMIT}`;
      }
    }
  });
  if (frees > 1) problem ??= 'only one drone or vehicle can be the free item';
  if (budgetSpent > budget) {
    problem ??=
      budget === 0
        ? 'only an Ace Driver or Roamer has a vehicle budget'
        : `that's $${budgetSpent} of a $${budget} vehicle budget`;
  }
  return {
    status: problem ? fail(problem) : OK,
    stats,
    cash,
    free: vehicles.some((v) => v.paidBy === 'free'),
    budgetSpent,
    budget,
  };
}
