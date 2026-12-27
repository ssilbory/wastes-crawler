// Fighters pinned down by a burst in a fight on foot (house rule, docs/rules-adaptation.md, Chrome
// Wastes: Pin): who can be, and when it is over. fire-actions.ts pins them.
import { flee, isUp } from './harm.ts';
import type { Battle, Combatant, Side } from './types.ts';

export interface Pinned {
  /** Whose fire it is. */
  by: string;
  /** They would have run, and will once it ends. */
  runs?: true;
}

/** Whether fire can pin someone at all: not drones, machines, spirits, or the mindless. */
export const pinnable = (c: Combatant): boolean =>
  !c.mindless && ['operator', 'npc', 'passenger'].includes(c.kind);

/**
 * A side's turn is over, and with it the pins on it: whoever meant to run does now. True if any did.
 */
export function endPins(b: Battle, side: Side): boolean {
  let ran = false;
  for (const c of b.combatants) {
    const { pinned } = c;
    if (!pinned || c.side !== side) continue;
    delete c.pinned;
    if (!pinned.runs || !isUp(c) || !flee(c)) continue;
    b.log.push(`${c.name} is up and running.`);
    ran = true;
  }
  return ran;
}
