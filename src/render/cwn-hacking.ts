// What an operator can hack in a Chrome fight (vendor/cwn-srd/ 4.2.2, 4.3.4), for the screens that
// offer it. Pure.
import { isUp } from '../game/cwn/combat/attack.ts';
import { DRONE_VERBS } from '../game/cwn/combat/hacking.ts';
import type { Battle, Combatant } from '../game/cwn/combat/types.ts';

export const verbsOf = (c: Combatant) => {
  const kit = c.kit;
  return kit ? DRONE_VERBS.filter((v) => kit.verbs[v]) : [];
};

/** Foes' machines that can be hacked. */
export const machinesOf = (b: Battle, c: Combatant) =>
  b.combatants.filter((x) => x.side !== c.side && x.hackable && isUp(x));

/** The machines they hold with Hijack. */
export const heldBy = (b: Battle, c: Combatant) =>
  b.combatants.filter((x) => x.hijackedBy === c.id && isUp(x));

/** Whether an operator has anything to hack, or a machine in hand to command. */
export const canHack = (b: Battle, c: Combatant): boolean =>
  c.kit !== null &&
  ((verbsOf(c).length > 0 && machinesOf(b, c).length > 0) || heldBy(b, c).length > 0);
