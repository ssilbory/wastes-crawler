// What the combat mods bring to a fight (vendor/cwn-srd/ 3.3.4 Biostabilizing, 3.4.5 Shock Burst and
// Thermal Charge), and where each stands in it.
import type { Dice } from '../../../data/schemas/index.ts';

/** Shock Burst on a weapon: once a fight, its next attack does more. */
export interface ShockBurst {
  damage: Dice;
  /** Added to the weapon's Shock. */
  shock: number;
  state: 'ready' | 'armed' | 'spent';
}

/** Thermal Charge's heat cells on a weapon: lit, they burn for the rest of the fight. */
export interface HeatCells {
  mod: string;
  /** What they add to damage under the mods' cap, and to Shock. */
  damage: number;
  shock: number;
  /** What Integral Toxins still adds to damage under the cap with the cells lit. */
  toxin: number;
  /** Fights left in them, and minutes until they're fresh again (0 when they are). */
  fights: number;
  wait: number;
  lit: boolean;
  /** Minutes they need after a fight they burned in. */
  rest: number;
}

/** A worn suit's Biostabilizing, ready for its one try. */
export interface Biomonitor {
  mod: string;
  bonus: number;
  difficulty: number;
  tried: boolean;
  /** Minutes the suit needs after a try. */
  rest: number;
}
