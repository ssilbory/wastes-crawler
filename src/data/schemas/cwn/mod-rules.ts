import { z } from 'zod';
import { DiceSchema, IdSchema } from '../common.ts';

/** What a played weapon mod does (3.4.5). */
export const WeaponModRuleSchema = z.strictObject({
  id: IdSchema,
  /** The weapon categories it fits; any carried weapon when missing. */
  fits: z
    .array(z.enum(['firearm', 'melee', 'heavy']))
    .min(1)
    .optional(),
  /** Its bonuses work only while the wielder has one of these cyber systems working. */
  needsCyber: z.array(IdSchema).min(1).optional(),
  hit: z.int().optional(),
  damage: z.int().optional(),
  shock: z.int().optional(),
  /** Integral Toxins: damage and Shock against all but drones and machines, which poison can't touch. */
  toxin: z.int().min(1).optional(),
  /** Extended Magazine: the magazine holds this many times as much. */
  magazineTimes: z.int().min(2).optional(),
  /** Heavy Sabot: Traumatic Hits on drones, machines, and armored vehicles. */
  vsMachines: z.literal(true).optional(),
  /** Stun Rounds: half range, no Trauma Die, and non-lethal. */
  stun: z.literal(true).optional(),
  /** Shock Burst: once a fight, damage on the next attack's hit and Shock added to it. */
  shockBurst: z.strictObject({ damage: DiceSchema, shock: z.int().min(1) }).optional(),
  /** Thermal Charge: what the lit cells add for a fight, and how many fights before their rest. */
  thermalCharge: z
    .strictObject({
      damage: z.int().min(1),
      shock: z.int().min(1),
      fights: z.int().min(1),
      restMinutes: z.int().min(1),
    })
    .optional(),
});
export type WeaponModRule = z.infer<typeof WeaponModRuleSchema>;

/** What a played armor mod does (3.3.4). */
export const ArmorModRuleSchema = z.strictObject({
  id: IdSchema,
  /** A mod that goes on only after this one (Trauma Dampers after Absorption Pads). */
  requires: IdSchema.optional(),
  ac: z.int().optional(),
  soak: z.int().min(1).optional(),
  traumaTarget: z.int().min(1).optional(),
  /** Biostabilizing: 2d6 and the bonus against the difficulty, once before its rest. */
  biostabilize: z
    .strictObject({
      bonus: z.int(),
      difficulty: z.int().min(1),
      restMinutes: z.int().min(1),
    })
    .optional(),
});
export type ArmorModRule = z.infer<typeof ArmorModRuleSchema>;

/** What a played drone mod does (3.8.2). */
export const DroneModRuleSchema = z.strictObject({
  id: IdSchema,
  /** Meters added to its Move. */
  move: z.int().optional(),
  ac: z.int().optional(),
  /** A share of the base hit points, rounded up. */
  hpPercent: z.int().min(1).optional(),
});
export type DroneModRule = z.infer<typeof DroneModRuleSchema>;

/** What a played cyberware mod does (3.6.6). */
export const CyberModRuleSchema = z.strictObject({
  id: IdSchema,
  /** The systems it fits; any system when missing. */
  systems: z.array(IdSchema).min(1).optional(),
  /** Systems it can't go on. */
  notOn: z.array(IdSchema).min(1).optional(),
  /** Fits only systems with at least this much permanent System Strain. */
  minStrain: z.number().min(0).optional(),
  /** Added to the system's permanent System Strain. */
  strain: z.number().optional(),
  /** Added to the base AC the system grants. */
  baseAc: z.int().optional(),
  /** Added to hit with firearms. */
  firearmHit: z.int().optional(),
  /** The system needs no monthly maintenance (3.6.4). */
  noUpkeep: z.literal(true).optional(),
});
export type CyberModRule = z.infer<typeof CyberModRuleSchema>;

/**
 * The gear mods the game plays, by kind, and what they do (data/content/chrome/mod-rules.json;
 * docs/rules-adaptation.md, Gear mods). SRD mods not listed have nothing in the game to act on.
 */
export const ModRulesSchema = z.strictObject({
  /** Mods' hit and damage bonuses on one attack stop here (3.4.5). */
  cap: z.int().min(1),
  /** Special components a drone mod takes, by its Fix level (Sam's call; 3.8.2 says none). */
  droneComponents: z.array(z.int().min(0)).min(1),
  weapon: z.array(WeaponModRuleSchema),
  armor: z.array(ArmorModRuleSchema),
  drone: z.array(DroneModRuleSchema),
  cyber: z.array(CyberModRuleSchema),
});
export type ModRules = z.infer<typeof ModRulesSchema>;
