// Attacks held for later in a fight on foot (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 2.4.4
// Hold An Action; Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Hold a shot).
import type { Rng } from '../../../rules/rng.ts';
import { aim, attack, isUp } from './attack.ts';
import { setTeam } from './team.ts';
import type { Battle, Combatant, CombatWeapon } from './types.ts';

/**
 * Held attacks go off just before a foe acts or comes closer, in the order the crew stand, while it
 * is up and the weapon reaches it. True if any did.
 */
export function setOff(b: Battle, rng: Rng, foe: Combatant, does: 'acts' | 'comes closer') {
  let any = false;
  for (const c of b.combatants) {
    const { hold } = c.team ?? {};
    if (!hold || c.side === foe.side || !isUp(c) || !isUp(foe)) continue;
    if (does === 'acts' ? hold.until !== foe.id : hold.until !== null) continue;
    const w = c.weapons[hold.weapon] as CombatWeapon;
    if (!aim(b, c, w, foe).ok) continue;
    setTeam(c, { hold: undefined });
    b.log.push(`${c.name} was holding for this: ${foe.name} ${does}.`);
    attack(b, rng, c, w, foe, { held: true });
    any = true;
  }
  return any;
}
