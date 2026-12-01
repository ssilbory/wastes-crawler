import { z } from 'zod';
import { AttributeSchema, DiceSchema } from '../common.ts';
import { CwnShockSchema, RangeSchema, TraumaSchema, cwnRecordBase } from './common.ts';

/** CWN 3.3.0. Prices are in dollars. */
export const CwnArmorSchema = z.strictObject({
  ...cwnRecordBase,
  /** Accessories add their AC, Soak, and Encumbrance to the armor they go on. */
  kind: z.enum(['armor', 'suit', 'accessory']),
  rangedAc: z.int(),
  meleeAc: z.int(),
  soak: z.int().min(0),
  encumbrance: z.int().min(0),
  /** Added to the wearer's Trauma Target. */
  traumaTargetModifier: z.int().min(0),
  obvious: z.boolean(),
  cost: z.int().positive(),
  /** @: needs a Contact or some special opportunity to buy. */
  restricted: z.boolean(),
  /** H: -1 to Sneak and Exert checks; several stack. */
  heavy: z.boolean(),
  /** NS: an accessory that can't go on suit armor. */
  notOnSuits: z.boolean(),
  description: z.string().min(1).nullable(),
});
export type CwnArmor = z.infer<typeof CwnArmorSchema>;

/**
 * CWN 3.4.2 (firearms), 3.4.3 (melee and thrown), 3.4.4 (heavy), and 3.9.3.1 (vehicle-only
 * weapons). Prices are in dollars.
 */
export const CwnWeaponSchema = z.strictObject({
  ...cwnRecordBase,
  category: z.enum(['firearm', 'melee', 'heavy', 'vehicle']),
  /** Null when the table gives "Spec.", "Gren.", or "-": the weapon's text says what it does. */
  damage: DiceSchema.nullable(),
  /** ^: damage is non-lethal unless the wielder wants otherwise. */
  nonLethal: z.boolean(),
  /** *: burst fire, three rounds for +2 to hit and damage. */
  burst: z.boolean(),
  /** #: can fire to suppress when braced or mounted. */
  suppress: z.boolean(),
  /** ¶: only from a stationary rest; otherwise it has a regular rifle's statistics. */
  restRequired: z.boolean(),
  /** !: its Trauma Die can inflict Traumatic Hits on drones, vehicles, and machines. */
  vsMachines: z.boolean(),
  /** Null for weapons with no range (melee only). */
  range: RangeSchema.nullable(),
  /** Null for weapons with no listed price. */
  cost: z.int().positive().nullable(),
  restricted: z.boolean(),
  magazine: z.int().min(1).nullable(),
  /** §: reloads with a Move action, or On Turn with Shoot-1. */
  quickReload: z.boolean(),
  /** Empty when the table gives "-" (mines and demo charges). */
  attributes: z.array(AttributeSchema),
  encumbrance: z.int().min(0).nullable(),
  twoHanded: z.boolean(),
  trauma: TraumaSchema.nullable(),
  shock: CwnShockSchema.nullable(),
});
export type CwnWeapon = z.infer<typeof CwnWeaponSchema>;

/** CWN 3.1.0 mission gear. Prices are in dollars. */
export const CwnGearSchema = z.strictObject({
  ...cwnRecordBase,
  cost: z.int().positive(),
  /** Null for "*" (no Encumbrance for any reasonable amount) and "-". */
  encumbrance: z.int().min(0).nullable(),
  /** ~: no Encumbrance while worn. */
  freeWhenWorn: z.boolean(),
  description: z.string().min(1).nullable(),
});
export type CwnGear = z.infer<typeof CwnGearSchema>;
