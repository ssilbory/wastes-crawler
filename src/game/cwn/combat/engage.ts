// Foes closing for melee (Sam's call, docs/rules-adaptation.md, Chrome Wastes: Range bands): a foe
// that reaches the melee band with a melee attack and no one there pulls a foe from the close band
// into melee with it (vendor/cwn-srd/ 2.4.4 Run; the bands are Sam's, Range bands).
import { engaged } from './attack.ts';
import { hired } from './harm.ts';
import { leaveSpot } from './spots.ts';
import { bestPrey } from './targeting.ts';
import { pulledAlong } from './team.ts';
import type { Battle, Combatant } from './types.ts';

/**
 * Whose turn closes for melee: a foe, or a hired NPC as the foes do, with a melee attack other
 * than bare hands.
 */
export const closesForMelee = (c: Combatant) =>
  (c.side === 'enemy' || hired(c)) && c.weapons.some((w) => w.melee && w.id !== 'unarmed-attack');

/** Whom a foe alone in the melee band would pull into it: the best in the close band. */
const preyOf = (b: Battle, c: Combatant, on?: Combatant): Combatant | null =>
  c.band !== 'melee' || engaged(b, c) || !closesForMelee(c) ? null : (on ?? bestPrey(b, c));

/** Pulls prey into melee with a foe alone in the melee band. */
export function engage(b: Battle, c: Combatant, on?: Combatant): boolean {
  const prey = preyOf(b, c, on);
  if (!prey) return false;
  pulledAlong(b, prey, (x) => {
    x.band = 'melee';
    leaveSpot(x);
  });
  b.log.push(`${c.name} closes with ${prey.name}.`);
  return true;
}

/**
 * A foe already in the melee band with no one there closes in on prey with a move, the Move
 * action or the Main as a second move (2.4.3), as a step in from close would. `nears` is told of it
 * first, and says whether it still can.
 */
export function closeIn(
  b: Battle,
  c: Combatant,
  on?: Combatant,
  nears: () => boolean = () => true,
): boolean {
  if (c.fixed || c.aboard || c.spell.snared || c.pinned || (c.moveUsed && c.mainUsed)) return false;
  if (!preyOf(b, c, on) || !nears()) return false;
  engage(b, c, on);
  if (!c.moveUsed) c.moveUsed = true;
  else c.mainUsed = true;
  return true;
}
