// Morale in a Chrome Wastes fight (vendor/cwn-srd/ 5.2.0 the check, 5.2.1 when it is made): the
// foes, and each wave of reinforcements on its own.
import { cwnBreaks, cwnMoraleRoll } from '../../../rules/cwn/core.ts';
import type { Rng } from '../../../rules/rng.ts';
import { flee, isUp } from './harm.ts';
import type { Battle, Combatant } from './types.ts';

/** The checks a group has already made this fight (5.2.1). */
export interface MoraleChecks {
  firstDeath: boolean;
  halfDown: boolean;
}

export const freshChecks = (): MoraleChecks => ({ firstDeath: false, halfDown: false });

// Sam's call (Machines): a destroyed machine counts as a death.
const died = (c: Combatant) =>
  c.status === 'dead' || (c.kind === 'machine' && c.status === 'destroyed');

/** A runner who got away is no loss to those still fighting (Sam's call). */
const lost = (b: Battle, c: Combatant) => !isUp(c) && !(b.runner?.away && b.runner.id === c.id);

/** 5.2.1: one roll for the group on its first death, and one when more than half are down. */
function checkGroup(
  b: Battle,
  rng: Rng,
  who: string,
  group: readonly Combatant[],
  checks: MoraleChecks,
): void {
  const dead = group.some(died);
  const half = group.filter((c) => lost(b, c)).length * 2 > group.length;
  const trigger = (dead && !checks.firstDeath) || (half && !checks.halfDown);
  if (dead) checks.firstDeath = true;
  if (half) checks.halfDown = true;
  if (!trigger) return;
  const roll = cwnMoraleRoll(rng);
  b.log.push(`${who} check their morale (${roll}).`);
  for (const c of group.filter(isUp)) {
    if (cwnBreaks(roll, c.morale as number))
      b.log.push(flee(c) ? `${c.name} breaks and runs.` : `${c.name} won’t run.`);
  }
}

/** After an action: every group that has just taken a loss that matters checks Morale (5.2.1). */
export function checkMorale(b: Battle, rng: Rng): void {
  const foes = b.combatants.filter((c) => c.side === 'enemy' && c.morale !== null);
  const arrived = b.arrived ?? [];
  const later = new Set(arrived.flatMap((a) => a.ids));
  const opening = foes.filter((c) => !later.has(c.id));
  checkGroup(b, rng, 'The foes', opening, b.moraleChecked);
  for (const { ids, checks } of arrived) {
    const wave = foes.filter((c) => ids.includes(c.id));
    checkGroup(b, rng, 'The reinforcements', wave, checks);
  }
}
