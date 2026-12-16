// What every quest has in either game: its saved state, and its schema around a game's own
// objectives and rewards.
import { z } from 'zod';
import { IdSchema } from './common.ts';

/** A quest taken (docs/rules-adaptation.md, Quests in Phase 6): the step in progress. */
export const QuestStateSchema = z.strictObject({
  status: z.enum(['active', 'ready', 'done', 'failed']),
  step: z.int().min(0),
  acceptedDay: z.int().min(0),
  /** Failed for good, in a game whose failed quests can otherwise be taken again. */
  lost: z.literal(true).optional(),
});
export type QuestState = z.infer<typeof QuestStateSchema>;

/** A quest's schema, given a game's schemas for one objective and for the reward. */
export const questSchema = <O extends z.ZodType<{ text: string }>, R extends z.ZodType>(
  objective: O,
  reward: R,
) =>
  z.strictObject({
    id: IdSchema,
    name: z.string().min(1),
    giver: IdSchema,
    /**
     * The giver who pays on turning it in, if not the one who offered it: a letter of introduction is
     * paid for by whoever it is addressed to (Sam's call).
     */
    payer: IdSchema.optional(),
    summary: z.string().min(1),
    prerequisites: z.strictObject({
      quests: z.array(IdSchema),
      /** The party's average PC level, rounded. */
      minLevel: z.int().min(1),
    }),
    /** Days to finish every step, counted from accepting; none if absent. */
    deadlineDays: z.int().min(1).optional(),
    objectives: z.array(objective).min(1),
    reward,
  });

/** A quest of either game, its objectives and reward known only as far as the shared code needs. */
export type QuestCore = z.infer<
  ReturnType<typeof questSchema<z.ZodType<{ text: string }>, z.ZodType>>
>;
