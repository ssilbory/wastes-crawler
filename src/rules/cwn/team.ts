// The numbers of the crew's team moves on foot (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt
// 2.4.4 Swarm Attack and Screen an Ally, 2.3.4 opposed checks; Sam's calls,
// docs/rules-adaptation.md, Chrome Wastes: Gang up, Shield a friend, and Mark).
import type { Rng } from '../rng.ts';
import { cwnPcWinsOpposed } from './core.ts';
import { opposedRoll } from './cyberspace.ts';

/** The most who can gang up on one foe. */
export const GANG_MOST = 4;

/** What the others in a gang add to the attack one of them makes. */
export const gangBonus = (others: number): { hit: number; damage: number } => ({
  hit: Math.min(6, others * 2),
  damage: Math.min(3, others),
});

/** What a mark adds to the next friend's shot. */
export const MARK_HIT = 1;

/**
 * An attacker's check against everyone shielding its target: which of them takes the attack, the
 * one who rolled worst of those who won, or null if none did.
 */
export function shieldCheck(rng: Rng, attacker: number, shields: readonly number[]): number | null {
  const against = opposedRoll(rng, attacker);
  let worst: { at: number; roll: number } | null = null;
  for (const [at, bonus] of shields.entries()) {
    const roll = opposedRoll(rng, bonus);
    if (cwnPcWinsOpposed(roll, against) && (!worst || roll < worst.roll)) worst = { at, roll };
  }
  return worst?.at ?? null;
}

/** The chance of each sum of two dice, from 2 to 12. */
const TWO_DICE = Array.from({ length: 11 }, (_, i) => ({
  sum: i + 2,
  chance: (6 - Math.abs(i - 5)) / 36,
}));

/** The chance that at least one shield takes the attack, for the odds shown. */
export function shieldChance(attacker: number, shields: readonly number[]): number {
  const loses = (shield: number, against: number) =>
    TWO_DICE.reduce((p, d) => p + (cwnPcWinsOpposed(d.sum + shield, against) ? 0 : d.chance), 0);
  return TWO_DICE.reduce((p, d) => {
    const through = shields.reduce((q, s) => q * loses(s, d.sum + attacker), 1);
    return p + d.chance * (1 - through);
  }, 0);
}
