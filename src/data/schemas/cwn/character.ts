import { z } from 'zod';
import { cwnRecordBase } from './common.ts';

/** A skill an Edge, focus, or background grants: a named skill, a choice of two, or a free pick. */
export const BonusSkillSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('skill'), skill: z.string().min(1) }),
  z.strictObject({ kind: z.literal('choice'), skills: z.array(z.string().min(1)).min(2) }),
  z.strictObject({ kind: z.literal('any-combat') }),
  z.strictObject({ kind: z.literal('any-skill') }),
  z.strictObject({ kind: z.literal('non-combat') }),
]);
export type BonusSkill = z.infer<typeof BonusSkillSchema>;

/** A Growth or Learning table entry (1.3.1): a skill, or an attribute bonus such as "+2 Physical". */
export const BackgroundEntrySchema = z.union([
  BonusSkillSchema,
  z.strictObject({
    kind: z.literal('attribute'),
    amount: z.int().min(1).max(2),
    pool: z.enum(['physical', 'mental', 'any']),
  }),
]);
export type BackgroundEntry = z.infer<typeof BackgroundEntrySchema>;

/** CWN 1.3.3: the free skill, a d6 Growth table, and a d8 Learning table. */
export const CwnBackgroundSchema = z.strictObject({
  ...cwnRecordBase,
  freeSkill: BonusSkillSchema,
  growth: z.array(BackgroundEntrySchema).length(6),
  learning: z.array(BackgroundEntrySchema).length(8),
});
export type CwnBackground = z.infer<typeof CwnBackgroundSchema>;

/** CWN 1.6.2: the vehicle and drone gear budgets of Ace Driver, Roamer, and Drone Pilot, by level. */
export const GearBudgetSchema = z.strictObject({
  /** "level-1" to "level-10". */
  id: z.string().regex(/^level-\d+$/),
  level: z.int().min(1).max(10),
  vehicle: z.int().positive(),
  drone: z.int().positive(),
});
export type GearBudget = z.infer<typeof GearBudgetSchema>;

/** CWN 1.2.3. Cast and Summon are the magic skills, for campaigns with magic. */
export const CwnSkillSchema = z.strictObject({
  ...cwnRecordBase,
  text: z.string().min(1),
  magic: z.boolean(),
});
export type CwnSkill = z.infer<typeof CwnSkillSchema>;

/** CWN 1.5.2 (common) and 1.5.3 (magical). */
export const EdgeSchema = z.strictObject({
  ...cwnRecordBase,
  text: z.string().min(1),
  magic: z.boolean(),
  /** "You may choose this Edge more than once" (Focused). */
  repeatable: z.boolean(),
  bonusSkills: z.array(BonusSkillSchema),
  /** "You gain both levels of the Pop Idol Focus" (Voice of the People). */
  grantsFocus: z.strictObject({ id: z.string().min(1), level: z.int().min(1).max(2) }).nullable(),
});
export type Edge = z.infer<typeof EdgeSchema>;

/** CWN 1.6.1. */
export const CwnFocusSchema = z.strictObject({
  ...cwnRecordBase,
  description: z.string().min(1),
  level1: z.string().min(1),
  level2: z.string().min(1).nullable(),
  /** The skills the first level grants. */
  bonusSkills: z.array(BonusSkillSchema),
});
export type CwnFocus = z.infer<typeof CwnFocusSchema>;
