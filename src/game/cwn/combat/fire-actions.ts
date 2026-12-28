// Covering fire and pinning in a fight on foot (vendor/cwn-srd/
// Cities_Without_Number_SRD_v1.0.txt 3.4.1.1, 3.4.1.2, 3.4.2, 3.4.4; Sam's calls,
// docs/rules-adaptation.md, Chrome Wastes: Covering fire and Pin): who can do either, and doing it.
import { BURST_ROUNDS, distance, type Band } from '../../../rules/cwn/bands.ts';
import { cwnSave, cwnSaveFails } from '../../../rules/cwn/core.ts';
import { inNormalRange, SUPPRESS_ROUNDS } from '../../../rules/cwn/fire.ts';
import type { Rng } from '../../../rules/rng.ts';
import { aim, isUp } from './attack.ts';
import { recordBlow } from './events.ts';
import { pinnable } from './pins.ts';
import { bandProblem, rake } from './rake.ts';
import { spotOf } from './spots.ts';
import type { Battle, Combatant, CombatWeapon } from './types.ts';

export type Fire =
  | { kind: 'pin'; weapon: number; target: string }
  /** Covering fire over one range band of the other side. */
  | { kind: 'suppress'; weapon: number; band: Band };
export type FireAction = Fire & { actor: string };

export const isFireAction = (a: { kind: string }): a is FireAction =>
  a.kind === 'pin' || a.kind === 'suppress';

/** Guns with no magazine, such as a sentry's, never run short. */
const short = (w: CombatWeapon, rounds: number) => w.loaded !== null && w.loaded < rounds;

/** What keeps a gun from covering fire: 3.4.2 wants it braced, and 3.4.4 a mount that can't move. */
function mountProblem(b: Battle, c: Combatant, w: CombatWeapon): string | null {
  if (!w.suppress) return 'not a gun for covering fire';
  if (c.fixed) return null;
  if (w.suppress === 'fixed') return 'it takes a fixed mount';
  return spotOf(b, c) ? null : 'brace it behind cover first';
}

function pinProblem(b: Battle, c: Combatant, w: CombatWeapon, t: Combatant | undefined) {
  if (!t || t.side === c.side || !isUp(t)) return 'no such target';
  if (!w.burst) return 'it takes a gun that fires bursts';
  if (short(w, BURST_ROUNDS)) return 'it takes three rounds';
  if (!pinnable(t)) return `${t.name} can’t be pinned`;
  if (t.pinned) return 'already pinned';
  const sighted = aim(b, c, w, t);
  if (!sighted.ok) return sighted.reason;
  return inNormalRange(w.range, distance(c.band, t.band)) ? null : 'past its normal range';
}

/** Why the action can't be taken now, or null. */
export function fireWhyNot(b: Battle, c: Combatant, a: FireAction): string | null {
  if (!b.ground) return 'only in a fight on foot';
  if (c.mainUsed) return 'the Main action is spent';
  const w = c.weapons[a.weapon];
  if (!w) return 'no such weapon';
  if (a.kind === 'pin')
    return pinProblem(
      b,
      c,
      w,
      b.combatants.find((x) => x.id === a.target),
    );
  return (
    mountProblem(b, c, w) ??
    (short(w, SUPPRESS_ROUNDS) ? 'it takes two rounds' : bandProblem(b, c, w, a.band))
  );
}

/** The chance a pin takes: that the target's Evasion save fails. */
export const pinChance = (t: Combatant): number => cwnSaveFails(t.evasionSave);

/** Takes the action; the caller has checked fireWhyNot. */
export function fireAct(b: Battle, rng: Rng, c: Combatant, a: FireAction): void {
  c.mainUsed = true;
  const w = c.weapons[a.weapon] as CombatWeapon;
  if (a.kind === 'suppress') return rake(b, rng, c, w, a.band);
  const t = b.combatants.find((x) => x.id === a.target) as Combatant;
  if (w.loaded !== null) w.loaded -= BURST_ROUNDS;
  const pin = !cwnSave(rng, t.evasionSave).success;
  if (pin) t.pinned = { by: c.id };
  recordBlow(b, pin ? 'turned' : 'miss', c, t, 0, { pin });
  b.log.push(
    pin
      ? `${c.name} pins ${t.name} down with ${w.name}.`
      : `${c.name} fires a burst over ${t.name}, who keeps moving.`,
  );
}
