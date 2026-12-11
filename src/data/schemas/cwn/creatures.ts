import { z } from 'zod';
import { DiceSchema, IdSchema } from '../common.ts';
import { SpiritDesignSchema } from './operator.ts';

/**
 * A WWN-style stat line (vendor/wwn-srd/5.0 Monsters and Foes/Monster and NPC Stats.md), or one of
 * Sam's house lines in the same form, before conversion to CWN (src/rules/cwn/convert.ts).
 */
export const WwnLineSchema = z.strictObject({
  /** The WWN line it is ("Thug or Militia"), or the house source. */
  source: z.string().min(1),
  hd: z.int().min(1),
  ac: z.int().min(10),
  hit: z.int(),
  attacks: z.int().min(1),
  /** Null for "Wpn": damage comes from the weapons carried. */
  damage: DiceSchema.nullable(),
  /** "Wpn+2": added to weapon damage and Shock. */
  damageBonus: z.int().min(0),
  shock: z.strictObject({ damage: z.int().min(0), maxAc: z.int().min(10).nullable() }).nullable(),
  morale: z.int().min(2).max(12),
  skill: z.int(),
  save: z.int().min(2).max(20),
});
export type WwnLine = z.infer<typeof WwnLineSchema>;

/**
 * A creature of the magical world, converted from a WWN line (Sam's calls, docs/rules-adaptation.md,
 * Chrome Wastes foes): orcs, trolls, dragons, zombies, and VR zombies.
 */
export const CreatureSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  portrait: IdSchema.optional(),
  text: z.string().min(1),
  line: WwnLineSchema,
  /** What its natural attack is called (Bite, Claws), for lines with their own damage. */
  attack: z.string().min(1),
  /** CWN weapons carried, for "Wpn" lines. */
  weapons: z.array(IdSchema),
  /** CWN armor worn, whose AC replaces the line's. */
  armor: IdSchema.nullable(),
  /** Damage Soak from cyber or hide. */
  soak: z.int().min(0),
  /** Never parleys: no reaction roll, always hostile. */
  mindless: z.boolean(),
  /** Can be hacked like a drone (VR zombies, Sam's call). */
  hackable: z.boolean(),
  /** A foe mage (8f3): Cast, the fight's Effort, and the spells it casts, in order of preference. */
  mage: z
    .strictObject({
      cast: z.int().min(0),
      effort: z.int().min(1),
      spells: z.array(IdSchema).min(1),
    })
    .nullable()
    .default(null),
  /** A foe summoner (8f3): Summon, Effort, and the spirits that come with it. */
  summoner: z
    .strictObject({
      summon: z.int().min(0),
      effort: z.int().min(1),
      spirits: z.array(SpiritDesignSchema).min(1),
    })
    .nullable()
    .default(null),
  /** A Graced foe's arts at work (8f3); its line already shows Skin of Steel and Hand of Doom. */
  arts: z.array(IdSchema).default([]),
  zombie: z
    .strictObject({
      /** Undead: twice a human's hit points, half damage from bullets, killed by a natural 20. */
      undead: z.boolean(),
      /** Its bite infects (Sam's call: a Physical save after the fight). */
      infects: z.boolean(),
      /** Fears fire: Arson makes it save or flee, else frenzy. */
      fearsFire: z.boolean(),
    })
    .nullable(),
});
export type Creature = z.infer<typeof CreatureSchema>;
