// The magic items an operator brings to a fight (Sam's calls, docs/rules-adaptation.md, Chrome
// Wastes magic items): wands, which a turn's Main action fires (vendor/cwn-srd/ 6.4.3).
import type { PreparedSpell } from './types.ts';

export interface WandKit {
  /** The stash item it is, so its charges go back after the fight. */
  uid: string;
  name: string;
  spell: PreparedSpell;
  /** The caster level it casts at. */
  level: number;
  charges: number;
}
