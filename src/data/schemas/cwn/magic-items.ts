import { z } from 'zod';
import { DiceSchema, IdSchema } from '../common.ts';

/**
 * A Chrome Wastes magic item (Sam's calls, docs/rules-adaptation.md, Chrome Wastes magic items):
 * vendor/cwn-srd/ 6.4 leaves the items to the GM, so these are house content, after the fantasy
 * game's (vendor/wwn-srd/4.0 Magic and Spellcasting/4.9.0 Magic Items and Enchanted Treasures.md).
 */
const base = { id: IdSchema, name: z.string().min(1), price: z.int().min(1) };
export const MagicItemSchema = z.discriminatedUnion('kind', [
  /** A magic weapon (WWN 4.9.3): its bonus to hit and damage, on a CWN weapon. */
  z.strictObject({
    ...base,
    kind: z.literal('weapon'),
    base: IdSchema,
    bonus: z.int().min(1).max(3),
  }),
  /** Magic armor (WWN 4.9.3): its bonus to AC, on a CWN armor. */
  z.strictObject({
    ...base,
    kind: z.literal('armor'),
    base: IdSchema,
    bonus: z.int().min(1).max(3),
  }),
  /** A wand holding a spell, cast at this level, with so many charges (WWN 4.9.4). */
  z.strictObject({
    ...base,
    kind: z.literal('wand'),
    spell: IdSchema,
    level: z.int().min(1).max(10),
    charges: z.int().min(1),
  }),
  /** A single-use elixir (WWN 4.9.2): hit points healed, and System Strain eased. */
  z.strictObject({
    ...base,
    kind: z.literal('elixir'),
    heal: DiceSchema.nullable(),
    strain: z.int().min(0),
  }),
  /** A worn ward: a bonus to a save, to AC, to Damage Soak, or to the maximum System Strain. */
  z.strictObject({
    ...base,
    kind: z.literal('charm'),
    ward: z.enum(['physical', 'evasion', 'mental', 'luck', 'ac', 'soak', 'strain']),
    bonus: z.int().min(1),
  }),
]);
export type MagicItem = z.infer<typeof MagicItemSchema>;

/** Where magic turns up, how grimoires are studied, and how long identifying takes. */
export const MagicTreasureSchema = z.strictObject({
  items: z.array(MagicItemSchema).min(1),
  /** A grimoire's price, and its study: so many shifts of so many steps of the day (Sam's call). */
  grimoire: z.strictObject({
    price: z.int().min(1),
    shifts: z.int().min(1),
    stepsPerShift: z.int().min(1),
  }),
  /** Steps of the day an identification takes (6.4.1). */
  identifySteps: z.int().min(1),
  /** A loot roll's 1 in N chance of magic, by the map's markup (farther out is richer). */
  loot: z.array(z.strictObject({ markup: z.int().min(0), odds: z.int().min(1) })).min(1),
  /** Of magic found, a 1 in N chance it's a grimoire. */
  grimoireOdds: z.int().min(1),
  /** Trade posts on maps at this markup or more shelve so many magic items a week. */
  market: z.strictObject({ minMarkup: z.int().min(0), count: z.int().min(0) }),
});
export type MagicTreasure = z.infer<typeof MagicTreasureSchema>;
