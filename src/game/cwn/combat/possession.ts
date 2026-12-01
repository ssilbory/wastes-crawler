// The machine spirit (Sam's house power, Ghost in the Machine, 8g): a spirit riding inside its
// summoner's vehicle, lending it AC, Speed, and its guns' aim while it lasts.
import { isUp } from './harm.ts';
import type { Battle, Combatant } from './types.ts';

export const GHOST = 'ghost-in-the-machine';
/** Its bonuses: AC +2, Speed +1, mounted guns +1 to hit. */
export const GHOST_AC = 2;
export const GHOST_SPEED = 1;
export const GHOST_HIT = 1;

/** Whether a spirit possessing this vehicle rides in it now. */
export function possessed(b: Battle, vehicleId: string): boolean {
  return b.combatants.some(
    (c) => c.spirit?.powers.includes(GHOST) && c.aboard === vehicleId && isUp(c),
  );
}

/** A spirit with the power goes into its summoner's vehicle, if they ride one. */
export function possess(spirit: Combatant, summoner: Combatant): void {
  if (spirit.spirit?.powers.includes(GHOST) && summoner.aboard) spirit.aboard = summoner.aboard;
}

/** A hexed engine: stalled through this round (8g). */
export const stalled = (b: Battle, v: Combatant): boolean =>
  v.spell.stalledUntil !== null && v.spell.stalledUntil >= b.round;
