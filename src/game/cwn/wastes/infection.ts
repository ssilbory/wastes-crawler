// Zombie infection in the wastes (Sam's calls, docs/rules-adaptation.md, Chrome Wastes foes): one
// Physical save after a fight for the bitten; the Infected recover no System Strain and take 2
// more every shift; Heal Injury, a street doc, or an elixir cures it; past their maximum Strain,
// they turn and are lost.
import type { Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { cwnSave } from '../../../rules/cwn/core.ts';
import { INFECTION_STRAIN, shiftsBetween } from '../../../rules/cwn/infection.ts';
import type { Rng } from '../../../rules/rng.ts';
import type { Battle } from '../combat/types.ts';
import { restMods } from './mod-charges.ts';
import { quarteredSlack } from './strain.ts';
import { addLog, type WastesContext } from './world.ts';
import { afterLoss, loseOperator } from './losses.ts';
import { shedFuel } from './fuel.ts';

/** After a fight: each bitten operator still alive saves or is Infected. */
export function catchInfections(w: WastesWorld, b: Battle, rng: Rng): void {
  for (const id of b.bitten ?? []) {
    const c = b.combatants.find((x) => x.id === id);
    if (!c || c.status === 'dead' || w.infected.includes(id)) continue;
    if (cwnSave(rng, c.physicalSave).success) {
      addLog(w, `${c.name} fights off the infection.`);
      continue;
    }
    w.infected = [...w.infected, id];
    addLog(w, `${c.name} is Infected.`);
  }
}

/**
 * Those whose Strain passes their maximum turn, and are lost to the crew. A rig with no quarters
 * lowers the maximum, but turns no one by that alone (Infection).
 */
function turn(ctx: WastesContext, w: WastesWorld): void {
  for (const o of w.crew.filter((x) => w.infected.includes(x.id))) {
    if (quarteredSlack(ctx, w, o) >= 0) continue;
    loseOperator(w, o.id);
    addLog(w, `${o.name} succumbs to the infection and turns.`);
  }
  afterLoss(w);
  shedFuel(ctx, w);
}

/** Says that the operator an action was for turned before its end; true if they did. */
export function turnedBefore(w: WastesWorld, o: Operator, end: string): boolean {
  if (w.crew.some((x) => x.id === o.id)) return false;
  addLog(w, `${o.name} turned before ${end}.`);
  return true;
}

/** The infection worsens for each shift that ends as the day goes from one step count to another. */
export function worsen(ctx: WastesContext, w: WastesWorld, from: number, to: number): void {
  const shifts = shiftsBetween(from, to);
  if (shifts < 1 || w.infected.length === 0) return;
  for (const id of w.infected)
    w.strain = { ...w.strain, [id]: (w.strain[id] ?? 0) + INFECTION_STRAIN * shifts };
  turn(ctx, w);
}

/** Spends steps of the day: used mods rest, and the infection worsens as shifts end. */
export function passSteps(
  ctx: WastesContext,
  w: WastesWorld,
  steps: number,
  restMinutes = steps * ctx.crawl.rules.minutesPerEighth,
): void {
  const from = w.steps;
  w.steps += steps;
  restMods(w, restMinutes);
  worsen(ctx, w, from, w.steps);
}

/** Ends an operator's infection; true if they had one. */
export function cureInfection(w: WastesWorld, id: string, how: string): boolean {
  if (!w.infected.includes(id)) return false;
  w.infected = w.infected.filter((x) => x !== id);
  const name = w.crew.find((o) => o.id === id)?.name ?? id;
  addLog(w, `${how} burns the infection out of ${name}.`);
  return true;
}
