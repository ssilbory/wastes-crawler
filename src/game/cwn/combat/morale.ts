// Morale in a Chrome Wastes fight (vendor/cwn-srd/ 5.2.0 the check, 5.2.1 when it is made): the
// foes, each wave of reinforcements on its own, and the crew's hired NPCs.
import { cwnBreaks, cwnMoraleRoll } from '../../../rules/cwn/core.ts';
import type { Rng } from '../../../rules/rng.ts';
import { flee, hired, isUp, staysPut } from './harm.ts';
import type { Battle, Combatant } from './types.ts';

/** The checks a group has already made this fight (5.2.1). */
export interface MoraleChecks {
  firstDeath: boolean;
  halfDown: boolean;
  /** Their leader fell, in a fight on foot (house rule: Foe roles). */
  leaderFell?: true;
}

export const freshChecks = (): MoraleChecks => ({ firstDeath: false, halfDown: false });

// Sam's call (Machines): a destroyed machine counts as a death.
const died = (c: Combatant) =>
  c.status === 'dead' || (c.kind === 'machine' && c.status === 'destroyed');

/** A runner who got away is no loss to those still fighting (Sam's call). */
const lost = (b: Battle, c: Combatant) => !isUp(c) && !(b.runner?.away && b.runner.id === c.id);

/** A leader who has fallen, not run, in a fight on foot. */
const ledThem = (b: Battle, c: Combatant) =>
  b.ground !== undefined && c.role?.leads === true && !isUp(c) && c.status !== 'fled';

/**
 * 5.2.1: one roll for the group on its first death, and one when more than half are down; on foot, one
 * when its leader falls (house rule: Foe roles). A loss that is more than one of these is one roll.
 */
function checkGroup(
  b: Battle,
  rng: Rng,
  who: string,
  group: readonly Combatant[],
  checks: MoraleChecks,
  testers: readonly Combatant[] = group,
): void {
  const dead = group.some(died);
  const half = group.filter((c) => lost(b, c)).length * 2 > group.length;
  const fallen = checks.leaderFell ? undefined : group.find((c) => ledThem(b, c));
  const trigger =
    (dead && !checks.firstDeath) || (half && !checks.halfDown) || (fallen && testers.some(isUp));
  if (dead) checks.firstDeath = true;
  if (half) checks.halfDown = true;
  if (fallen) checks.leaderFell = true;
  if (!trigger) return;
  const roll = cwnMoraleRoll(rng);
  const why = fallen ? ` with ${fallen.name} down` : '';
  b.log.push(`${who} check their morale${why} (${roll}).`);
  for (const c of testers.filter(isUp)) {
    if (cwnBreaks(roll, c.morale as number))
      b.log.push(flee(c) ? `${c.name} breaks and runs.` : staysPut(c, `${c.name} won’t run.`));
  }
}

/**
 * The crew's losses, for its hired NPCs' Morale: operators and the NPCs themselves count.
 * Passengers, drones, vehicles, and spirits don't. PCs never check (5.2.0).
 */
const crewFighters = (b: Battle) =>
  b.combatants.filter((c) => (c.side === 'party' && c.kind === 'operator') || hired(c));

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
  const guards = b.combatants.filter((c) => hired(c) && c.morale !== null);
  if (!guards.some(isUp)) return;
  b.hiredMorale ??= freshChecks();
  checkGroup(b, rng, 'The hired guards', crewFighters(b), b.hiredMorale, guards);
}
