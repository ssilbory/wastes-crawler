import { z } from 'zod';
import { AttributeSchema, IdSchema } from '../common.ts';
import { CyberwareSchema } from './cyber.ts';

/**
 * What a cyber system does to the sheet and to installing it, read from its CWN 3.6.7 text
 * (data/content/chrome/cyber-rules.json). Systems not listed change nothing the game tracks yet.
 */
export const CyberEffectSchema = z.strictObject({
  id: IdSchema,
  /** "Gains a Strength score of 14, or +2 if already 14 or higher" or "a Strength score of 18". */
  attribute: z
    .strictObject({ attribute: AttributeSchema, to: z.enum(['fourteen-or-plus-two', 'eighteen']) })
    .optional(),
  /** Dermal Armor's base ranged and melee AC. */
  baseAc: z.int().min(10).optional(),
  /** Added to the Trauma Target. */
  traumaTarget: z.int().min(1).optional(),
  /** Ignores the first instance of Shock each round (Dermal Armor II and III). */
  ignoresFirstShock: z.boolean().optional(),
  /** Lets its wearer shield a friend from gunfire (Shield a friend). */
  blocksGunfire: z.boolean().optional(),
  /** The Constitution counted for System Strain (Full Body Conversion's 20). */
  strainCapacity: z.int().min(1).optional(),
  /** Ignores cyber System Strain up to this minus the Constitution score (Infrastructure Baseline). */
  strainAllowance: z.int().min(1).optional(),
  /** Its System Strain is halved while one of these is installed (cybereyes for eye mods). */
  halvedBy: z.array(IdSchema).optional(),
  /** Can only be installed alongside one of these systems, or one of this type, or with this score. */
  requires: z
    .strictObject({
      anyOf: z.array(IdSchema).optional(),
      type: z.enum(['body', 'head', 'skin', 'limb', 'sensory', 'nerve']).optional(),
      score: z.strictObject({ attribute: AttributeSchema, min: z.int() }).optional(),
    })
    .optional(),
  /** Installs at the cost and difficulty of this much System Strain (Full Body Conversion's 4). */
  installAs: z.number().min(0).optional(),
  /** Can be installed more than once, each copy costing this much more Strain (Redundant Systems). */
  repeatStrain: z.number().min(0).optional(),
  /**
   * Enhanced Reflexes: bonus Main actions a fight (with a bonus Move action too, from II), at
   * most one a round (3.6.7.7). Played in fights since 8d (Sam's call).
   */
  reflexes: z.strictObject({ uses: z.int().min(1), move: z.boolean() }).optional(),
});
export type CyberEffect = z.infer<typeof CyberEffectSchema>;

/** What a chrome syndrome does to the sheet (CWN 3.6.8.3). Unlisted ones are played by the player. */
export const SyndromeEffectSchema = z.strictObject({
  id: IdSchema,
  /** Fearless: maximum HP lowered by this percentage, rounded down. */
  maxHpPercent: z.int().max(0).optional(),
  /** Hypervigilant: permanent System Strain. */
  permanentStrain: z.int().min(1).optional(),
  /** Stressed: the lowest attribute's modifier changes by this, to the floor given. */
  lowestModifier: z.strictObject({ change: z.int(), floor: z.int() }).optional(),
});
export type SyndromeEffect = z.infer<typeof SyndromeEffectSchema>;

/** A system players look for under another type's heading, where the creation step points to it. */
export const ListedElsewhereSchema = z.strictObject({
  under: CyberwareSchema.shape.type,
  system: IdSchema,
});
export type ListedElsewhere = z.infer<typeof ListedElsewhereSchema>;

export const CyberRulesSchema = z.strictObject({
  systems: z.array(CyberEffectSchema),
  listedElsewhere: z.array(ListedElsewhereSchema),
  syndromes: z.array(SyndromeEffectSchema),
});
export type CyberRules = z.infer<typeof CyberRulesSchema>;
