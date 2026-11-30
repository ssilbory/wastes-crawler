// Banishing others' spirits (vendor/cwn-srd/ 6.2.4): a Main action and a point of Summoner Effort
// for the day, at a spirit within thirty meters, an opposed Cha/Summon check against its summoner
// (or its hit dice +2 if it's uncontrolled), and a d8 a Summon level of damage on a success.
import { distance } from '../../../rules/cwn/bands.ts';
import { rollDice } from '../../../rules/dice.ts';
import type { Rng } from '../../../rules/rng.ts';
import { hurt, isUp } from './harm.ts';
import type { Battle, Combatant, SummonKit, SpiritTraits } from './types.ts';

export type BanishAction = { kind: 'banish'; actor: string; spirit: string };

const get = (b: Battle, id: string) => b.combatants.find((c) => c.id === id);

export function banishWhyNot(b: Battle, actor: Combatant, a: BanishAction): string | null {
  const kit = actor.summon as SummonKit;
  if (kit.effort < 1) return 'no Summoner Effort left';
  const s = get(b, a.spirit);
  if (!s?.spirit || !isUp(s) || s.side === actor.side) return 'no foe spirit there';
  // Thirty meters: the close band, not far.
  return distance(actor.band, s.band) === 'far' ? 'too far to banish' : null;
}

/** 2d6 plus a skill and a modifier, for an opposed check. */
const check = (rng: Rng, bonus: number) => rollDice(rng, 2, 6).reduce((t, d) => t + d, 0) + bonus;

/** The banishment; the caller has checked banishWhyNot. */
export function banishAct(b: Battle, rng: Rng, actor: Combatant, a: BanishAction): void {
  const kit = actor.summon as SummonKit;
  const s = get(b, a.spirit) as Combatant;
  const traits = s.spirit as SpiritTraits;
  actor.mainUsed = true;
  kit.effort -= 1;
  kit.dayCommitted += 1;
  const owner = get(b, traits.summoner);
  const against =
    owner?.summon && isUp(owner) ? owner.summon.summon + owner.summon.cha : traits.hitDice + 2;
  if (check(rng, kit.summon + kit.cha) <= check(rng, against)) {
    b.log.push(`${actor.name} tries to banish ${s.name}, and it holds.`);
    return;
  }
  // Summon-0 still has some pull: a d8 at least (Sam's call).
  const damage = rollDice(rng, Math.max(1, kit.summon), 8).reduce((t, d) => t + d, 0);
  b.log.push(`${actor.name} tears at ${s.name} for ${damage}.`);
  hurt(b, rng, s, damage, false);
}
