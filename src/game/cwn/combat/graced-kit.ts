// What a Graced brings to a fight (vendor/cwn-srd/ 6.3.1.1), and Enhanced Reflexes (3.6.7.7),
// which Alacrity works as.
import type { CombatWeapon } from './types.ts';

export interface GracedKit {
  level: number;
  /** Occult Pavis: saves against magic rolled twice, the better kept. */
  pavis: boolean;
  /** Spiritbane: the level added against spirits, and the round of its last reroll. */
  spiritbane: boolean;
  rerollRound: number | null;
  /** Refulgent Vitality: stabilizes on falling, unless killed outright. */
  vitality: boolean;
  /** Blades of Will: every melee weapon it can conjure, and the round it last conjured one. */
  blades: CombatWeapon[];
  conjuredRound: number | null;
  /** Martial Instinct's bonus rolls a day (the used ones are in dayUses); null without it. */
  instinct: number | null;
  /** Arcane Skill's skill: +1 to its checks, and no tools needed. */
  skill: string | null;
}

/** Enhanced Reflexes, or Alacrity: bonus Main (and Move) actions left this fight. */
export interface ReflexKit {
  uses: number;
  move: boolean;
  usedRound: number | null;
  /** This turn's Main action came from them, so it can't go to cyberspace. */
  action: boolean;
}
