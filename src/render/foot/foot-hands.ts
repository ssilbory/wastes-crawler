// The weapon in an operator's hand in a Chrome fight on foot: the one their orders are given with,
// until the player switches it. Pure.
import type { Combatant, CombatWeapon } from '../../game/cwn/combat/types.ts';
import { stateOf } from '../cwn-commands.ts';

export interface Hand {
  /** The same as weapons come and go: its id, and which of that id it is. */
  key: string;
  /** "Combat Rifle", "Lit: Sword", or "Heavy Pistol 2" for the second of two. */
  name: string;
  /** "24/30" for a gun with a magazine, else empty. */
  ammo: string;
}

const ammoOf = (w: CombatWeapon) => (w.magazine === null ? '' : `${w.loaded}/${w.magazine}`);

export function handsOf(c: Combatant): Hand[] {
  return c.weapons.map((w, i) => {
    const nth = c.weapons.slice(0, i).filter((x) => x.id === w.id).length + 1;
    const twins = c.weapons.filter((x) => x.name === w.name).length > 1;
    const state = stateOf(w);
    return {
      key: `${w.id}:${nth}`,
      name: `${state ? `${state}: ` : ''}${w.name}${twins ? ` ${nth}` : ''}`,
      ammo: ammoOf(w),
    };
  });
}

/** Which of their weapons is in hand: the one taken up, while they have it, else the first. */
export const handIndex = (hands: readonly Hand[], taken: string | undefined): number =>
  Math.max(
    0,
    hands.findIndex((h) => h.key === taken),
  );
