import { z } from 'zod';
import { IdSchema } from '../common.ts';
import { BackgroundEntrySchema, BonusSkillSchema } from './character.ts';

/**
 * A race, played as a background in games with magic (Sam's calls, docs/rules-adaptation.md,
 * Chrome Wastes races): a free skill and Growth and Learning tables as CWN 1.3.1 has them, one
 * house trait, and what cyber costs them.
 */
export const RaceSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  text: z.string().min(1),
  freeSkill: BonusSkillSchema,
  growth: z.array(BackgroundEntrySchema).length(6),
  learning: z.array(BackgroundEntrySchema).length(8),
  trait: z.enum(['ferocity', 'fast-healing', 'keen-senses', 'iron-body', 'small-target']),
  /** Cyber's price for them, as a percentage more than list. */
  cyberCostPercent: z.int().min(0),
  /** System Strain each installed system adds on top of its own. */
  cyberStrain: z.int().min(0),
});
export type Race = z.infer<typeof RaceSchema>;
export type RaceTrait = Race['trait'];
