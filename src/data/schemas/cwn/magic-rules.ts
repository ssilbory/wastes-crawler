import { z } from 'zod';
import { AttributeSchema, IdSchema } from '../common.ts';
import { MagicTreasureSchema } from './magic-items.ts';
import { RaceSchema } from './races.ts';
import { SpellSchema, SpiritFormSchema, SpiritPowerSchema } from './magic.ts';

/**
 * How a spell plays in a Chrome Wastes fight (Sam's calls, docs/rules-adaptation.md, Chrome Wastes
 * mages): who it targets, whether it reaches only minds, and what it spreads to. The spell's text,
 * Effort, and duration come from data/cwn-srd/spells.json (vendor/cwn-srd/ 6.1.3.5).
 */
export const SpellRuleSchema = z.strictObject({
  id: IdSchema,
  /** A foe, an ally operator (the caster too), anyone, or the caster alone. */
  target: z.enum(['foe', 'ally', 'any', 'self']),
  /** Touches its target: an ally anywhere, as first aid reaches. */
  touch: z.boolean(),
  /** Works only on living minds: not on drones, machines, or vehicles. */
  mind: z.boolean(),
  /** Spreads to every foe in the target's band: always, or only when cast with Effort for the day. */
  area: z.enum(['none', 'always', 'day']),
  /** Targets a vehicle, not a person (house vehicle spells, 8g). */
  vehicle: z.boolean().optional(),
});
export type SpellRule = z.infer<typeof SpellRuleSchema>;

/**
 * A spirit power the game plays (6.2.8): whether only a Physical Form can take it, and the power it
 * builds on (Spirit of War and Hideous Talons improve Violent Will).
 */
export const SpiritPowerRuleSchema = z.strictObject({
  id: IdSchema,
  physical: z.boolean(),
  needs: IdSchema.nullable(),
});
export type SpiritPowerRule = z.infer<typeof SpiritPowerRuleSchema>;

/**
 * A Graced art the game plays (6.3.1.1; Sam's call: those with a use in the game): the attribute
 * modifier it raises, the cyber it works as (Alacrity as Enhanced Reflexes), and the art it
 * upgrades for the difference in cost.
 */
export const GracedArtRuleSchema = z.strictObject({
  id: IdSchema,
  attribute: AttributeSchema.optional(),
  as: IdSchema.optional(),
  upgradeOf: IdSchema.optional(),
});
export type GracedArtRule = z.infer<typeof GracedArtRuleSchema>;

/** data/content/chrome/magic-rules.json. */
export const MagicRulesSchema = z.strictObject({
  /** Spells a new Spellcaster picks (6.1.3.1). */
  startingSpells: z.int().min(1),
  /** The spells that do something in the game; others can't be picked or found yet. */
  spells: z.array(SpellRuleSchema).min(1),
  /** The spirit powers that do something in the game (Sam's call: those used in fights). */
  spiritPowers: z.array(SpiritPowerRuleSchema).min(1),
  /** The Graced arts that do something in the game; others can't be bought yet. */
  arts: z.array(GracedArtRuleSchema).min(1),
  /** The skills the game rolls checks for, which Arcane Skill can pick (Sam's call). */
  artSkills: z.array(IdSchema).min(1),
  /** Magic items and grimoires (8e). */
  treasure: MagicTreasureSchema,
  /** Sam's house magic (8g): vehicle spells, road forms, and the machine-spirit power. */
  house: z.strictObject({
    spells: z.array(SpellSchema),
    forms: z.array(SpiritFormSchema),
    powers: z.array(SpiritPowerSchema),
  }),
  /** The races, each a background (8f1). */
  races: z.array(RaceSchema).min(1),
});
export type MagicRules = z.infer<typeof MagicRulesSchema>;
