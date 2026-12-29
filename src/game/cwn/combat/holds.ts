// Attacks held for later in a fight on foot (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 2.4.4
// Hold An Action; Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Hold a shot).
import type { Rng } from '../../../rules/rng.ts';
import { aim, attack, foesOf, isUp } from './attack.ts';
import { closesForMelee } from './engage.ts';
import { roleOf } from './roles.ts';
import { setTeam } from './team.ts';
import type { Battle, Combatant, CombatWeapon } from './types.ts';

/** What sets held attacks off: a foe about to act or move in, or, for a blow, one who just has. */
export type Trigger = 'acts' | 'comes closer' | 'comes within reach';

function due(w: CombatWeapon, until: string | null, foe: Combatant, does: Trigger): boolean {
  if (does === 'acts') return until === foe.id;
  if (does === 'comes closer') return until === null;
  return w.melee && (until === null || until === foe.id);
}

/**
 * Held attacks go off just before a foe acts or comes closer, and blows as it comes within reach, in
 * the order the crew stand, while it is up and the weapon reaches it. True if any did.
 */
export function setOff(b: Battle, rng: Rng, foe: Combatant, does: Trigger): boolean {
  let any = false;
  for (const c of b.combatants) {
    const { hold } = c.team ?? {};
    if (!hold || c.side === foe.side || !isUp(c) || !isUp(foe)) continue;
    const w = c.weapons[hold.weapon] as CombatWeapon;
    if (!due(w, hold.until, foe, does) || !aim(b, c, w, foe).ok) continue;
    setTeam(c, { hold: undefined });
    b.log.push(`${c.name} was holding for this: ${foe.name} ${does}.`);
    attack(b, rng, c, w, foe, { held: true });
    any = true;
  }
  return any;
}

/** Sets held attacks off, settles what came of them, and says whether the foe can still go on. */
export function goesOn(
  b: Battle,
  rng: Rng,
  foe: Combatant,
  does: Trigger,
  settle: (b: Battle, rng: Rng) => void,
): boolean {
  if (setOff(b, rng, foe, does)) settle(b, rng);
  return isUp(foe) && !b.winner;
}

/** Whether a foe goes into the melee band by itself: rushers, and near spirits with only blows. */
const comesIn = (f: Combatant): boolean =>
  !f.fixed &&
  !f.spell.snared &&
  !f.pinned &&
  f.kind !== 'drone' &&
  (f.spirit
    ? f.band === 'close' && f.weapons.length > 0 && f.weapons.every((w) => w.melee)
    : roleOf(f).fights === 'rusher');

/** Whether a foe could come to stand where this blow reaches it, on its next turn. */
function couldMeet(b: Battle, c: Combatant, w: CombatWeapon, f: Combatant): boolean {
  if (f.band === 'melee' && c.band === 'melee') return false;
  if (!aim(b, { ...c, band: 'melee' }, w, { ...f, band: 'melee' }).ok || !comesIn(f)) return false;
  // Someone in the close band is only met by a foe who pulls them into melee (Melee engage).
  return c.band === 'melee' || (c.band === 'close' && !f.spirit && closesForMelee(f));
}

/** Why an attack can't be held for this foe, or with null for any, or null. */
export function holdProblem(
  b: Battle,
  c: Combatant,
  w: CombatWeapon,
  t: Combatant | null,
): string | null {
  if (w.loaded === 0) return 'empty';
  if (!w.melee) return null;
  if (t) {
    return aim(b, c, w, t).ok || couldMeet(b, c, w, t) ? null : `${t.name} won’t come to blows`;
  }
  const any = foesOf(b, c).some((f) => isUp(f) && couldMeet(b, c, w, f));
  return any ? null : 'no foe will come to blows';
}
