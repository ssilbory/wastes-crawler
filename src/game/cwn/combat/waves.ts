// Foes who join or leave a Chrome Wastes fight at a set round (Sam's calls): waves of
// reinforcements, acting on their side's initiative, which isn't re-rolled (vendor/cwn-srd/ 2.4.1),
// and a runner who drives off. A free round (2.4.2.2) is round 1, as the fight counts it.
import { flee, isUp } from './harm.ts';
import { freshChecks, type MoraleChecks } from './morale.ts';
import type { Battle, Combatant } from './types.ts';

/** Foes who join at the start of a round, or open the fight if it's the first. */
export interface Wave {
  round: number;
  /** Their ids must be unlike anyone else's in the fight, other waves included. */
  combatants: Combatant[];
}

/** A wave that has joined, with Morale checks of its own (5.2.1). */
export interface Arrival {
  ids: string[];
  /** The round they arrived in. */
  round: number;
  checks: MoraleChecks;
}

/** A foe who leaves at the end of a round, in a parked vehicle that isn't a combatant. */
export interface Runner {
  id: string;
  round: number;
  /** The vehicle's name, for the log. */
  vehicle: string;
  away: boolean;
}

/** What a fight has in store when it begins. */
export interface BattlePlan {
  waves?: readonly Wave[];
  runner?: Omit<Runner, 'away'>;
}

/** A plan read for a fight: who opens it and what waits, copied; a twice-used id throws. */
export function readPlan(
  plan: BattlePlan,
  fighters: readonly Combatant[] = [],
): {
  opening: Combatant[];
  later: Pick<Battle, 'waves' | 'runner'>;
} {
  const waves = (plan.waves ?? [])
    .filter((w) => w.combatants.length > 0)
    .map((w) => ({ round: w.round, combatants: structuredClone(w.combatants) }));
  const ids =
    waves.length > 0 ? [...fighters, ...waves.flatMap((w) => w.combatants)].map((c) => c.id) : [];
  const twice = ids.find((id, i) => ids.indexOf(id) !== i);
  if (twice !== undefined) throw new Error(`combatant ${twice} is in the fight twice`);
  const later = waves.filter((w) => w.round > 1);
  return {
    opening: waves.filter((w) => w.round <= 1).flatMap((w) => w.combatants),
    later: {
      ...(later.length > 0 && { waves: later }),
      ...(plan.runner && { runner: { ...plan.runner, away: false } }),
    },
  };
}

export const waveComing = (b: Battle): boolean => (b.waves ?? []).length > 0;

/**
 * A fight on foot: no vehicle in it, wrecked ones included, and none in a wave still to come. The
 * one a runner leaves in stands parked, and isn't a combatant, so it doesn't count.
 */
export const battleOnFoot = (b: Battle): boolean =>
  ![...b.combatants, ...(b.waves ?? []).flatMap((w) => w.combatants)].some(
    (c) => c.kind === 'vehicle',
  );

/** Between waves: no one stands against this combatant, so there is no one to close with. */
export const betweenWaves = (b: Battle, c: Combatant): boolean =>
  waveComing(b) && !b.combatants.some((x) => x.side !== c.side && isUp(x));

/** A round begins: the waves due join their side. */
export function bringWaves(b: Battle): void {
  const waves = b.waves ?? [];
  for (const { combatants } of waves.filter((w) => w.round <= b.round)) {
    b.combatants.push(...combatants);
    const wave = { ids: combatants.map((c) => c.id), round: b.round, checks: freshChecks() };
    b.arrived = [...(b.arrived ?? []), wave];
    b.lull = false;
    // With wheels under the foes again, the crew is asked afresh once they're wrecked.
    if (combatants.some((c) => c.kind === 'vehicle')) b.roadExitAnswered = false;
    b.log.push(`Reinforcements arrive: ${combatants.map((c) => c.name).join(', ')}.`);
  }
  if (waves.length > 0) b.waves = waves.filter((w) => w.round > b.round);
}

/** A round ends: the runner drives off if it's their round and nothing holds them. */
export function runnerLeaves(b: Battle): void {
  const r = b.runner;
  if (r?.round !== b.round) return;
  const c = b.combatants.find((x) => x.id === r.id && x.side === 'enemy' && isUp(x));
  if (!c) return;
  // Stunned (6.1.3.3), or held by a snare (6.2.8) or a pin; the paralyzed and knocked out aren't up.
  if (c.spell.skipTurn || c.spell.snared || c.pinned) {
    b.log.push(`${c.name} can’t get to the ${r.vehicle}.`);
    return;
  }
  r.away = flee(c);
  b.log.push(
    r.away ? `${c.name} drives off in the ${r.vehicle}.` : `${c.name} won’t run, and fights on.`,
  );
}
