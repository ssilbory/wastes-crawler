import { z } from 'zod';
import { cwnRecordBase } from './common.ts';

/** CWN 3.8.1: a drone model. */
export const DroneSchema = z.strictObject({
  ...cwnRecordBase,
  cost: z.int().positive(),
  ac: z.int().min(10),
  traumaTarget: z.int().min(6),
  hp: z.int().min(1),
  /** The most fittings it can mount. */
  fittings: z.int().min(0),
  move: z.strictObject({ meters: z.int().min(1), mode: z.enum(['ground', 'fly', 'swim']) }),
  hardpoints: z.int().min(0),
  /** Null for drones too big to carry ("-"). */
  encumbrance: z.int().min(1).nullable(),
});
export type Drone = z.infer<typeof DroneSchema>;

/** CWN 3.8.3: a drone fitting, priced as a percentage of the drone's base cost. */
export const DroneFittingSchema = z.strictObject({
  ...cwnRecordBase,
  costPercent: z.int().min(1).max(100),
  text: z.string().min(1),
});
export type DroneFitting = z.infer<typeof DroneFittingSchema>;

/**
 * What a fitting needs and does, read from its 3.8.3 text (data/content/chrome/drone-rules.json).
 * Fittings not listed fit any drone once and change nothing the game tracks yet.
 */
export const FittingRuleSchema = z.strictObject({
  id: z.string().min(1),
  /** How many times it can go on one drone; "once per two points of Encumbrance" is per-two-enc. */
  max: z.union([z.int().min(1), z.literal('unlimited'), z.literal('per-two-enc')]).optional(),
  /** Counts as this many fittings (Weapon Hardpoint's 2). */
  slots: z.int().min(1).optional(),
  modes: z.array(z.enum(['ground', 'fly', 'swim'])).optional(),
  minEncumbrance: z.int().min(1).optional(),
  maxEncumbrance: z.int().min(1).optional(),
  /** Has an effect only on man-portable drones (Improved Armor, Enhanced Structure). */
  portableOnly: z.boolean().optional(),
  ac: z.strictObject({ bonus: z.int(), max: z.int() }).optional(),
  hpPercent: z.int().min(1).optional(),
  encumbrance: z.int().optional(),
  hardpoints: z.int().min(1).optional(),
  batteryHours: z.int().min(1).optional(),
  /** Autonomous attacks, at +2 (Command Deck/Kill). */
  autonomousAttack: z.boolean().optional(),
  /** Adds the pilot's Drive or Program to autonomous attacks (Improved Targeting Logic). */
  targetingLogic: z.boolean().optional(),
});
export type FittingRule = z.infer<typeof FittingRuleSchema>;

export const DroneRulesSchema = z.strictObject({ fittings: z.array(FittingRuleSchema) });
export type DroneRules = z.infer<typeof DroneRulesSchema>;
