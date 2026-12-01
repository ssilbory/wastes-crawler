// What makes a foe a zombie in a fight (Sam's calls, docs/rules-adaptation.md, Chrome Wastes foes).

export interface ZombieKit {
  /** Twice a human's hit points, half damage from bullets, killed by a natural 20. */
  undead: boolean;
  /** Its bite infects whoever it hits (a Physical save after the fight). */
  infects: boolean;
  /** Arson makes it save or flee; a burning zombie frenzies. */
  fearsFire: boolean;
  /** Set alight and frenzied: -2 to hit. */
  frenzy: boolean;
}
