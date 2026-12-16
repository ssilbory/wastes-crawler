// Chrome Wastes jobs (docs/rules-adaptation.md, Chrome Wastes: Jobs): who offers them, their steps,
// and their pay, around the quest fields both games share.
import { z } from 'zod';
import { IdSchema } from '../common.ts';
import { questSchema } from '../quest-core.ts';

/** One step of a job. */
export const JobObjectiveSchema = z.discriminatedUnion('kind', [
  /** Beat a boss of the ladder, by its rung. */
  z.strictObject({ kind: z.literal('kill'), rung: IdSchema, text: z.string().min(1) }),
  /** Beat everything in a crawl site. */
  z.strictObject({ kind: z.literal('clear'), site: IdSchema, text: z.string().min(1) }),
  /** Bring back to the payer an item found in a crawl site, or a datafile from its network. */
  z.strictObject({
    kind: z.literal('fetch'),
    site: IdSchema,
    /** The item's name, or null for a datafile. */
    item: z.string().min(1).nullable(),
    text: z.string().min(1),
    /** What to do once the crew has it. */
    back: z.string().min(1),
  }),
  /** Carry cargo, loaded on taking the job, to another settlement. */
  z.strictObject({
    kind: z.literal('deliver'),
    item: z.string().min(1),
    to: IdSchema,
    text: z.string().min(1),
  }),
  /** Bring someone who boards on taking the job to another settlement; only ever the first step. */
  z.strictObject({
    kind: z.literal('escort'),
    name: z.string().min(1),
    /** Their stat line in data/cwn-srd/npcs.json. */
    npc: IdSchema,
    to: IdSchema,
    text: z.string().min(1),
  }),
]);
export type JobObjective = z.infer<typeof JobObjectiveSchema>;

export const JobRewardSchema = z.strictObject({
  /** Into the rig's stash. */
  bullets: z.int().min(0),
  scrap: z.int().min(0),
  /** Only from a payer where credits are taken. */
  credits: z.int().min(0),
  /** For each operator, over what the ladder gives. */
  xp: z.int().min(0),
  /** The datafile fetched sells to the payer for its full worth in credits, and that is the pay. */
  fileValue: z.literal(true).optional(),
  /** A service the payer's settlement offers this crew from then on. */
  unlock: z.literal('codesmith').optional(),
  /** Paid where the crew stands the moment the last step is done. */
  atOnce: z.literal(true).optional(),
});
export type JobReward = z.infer<typeof JobRewardSchema>;

/** Without the deadline jobs never act on: the strict schema refuses one. */
export const JobSchema = questSchema(JobObjectiveSchema, JobRewardSchema)
  .omit({ deadlineDays: true })
  .extend({
    /** The log's and journal's line once it is paid. */
    completion: z.string().min(1),
  });
export type Job = z.infer<typeof JobSchema>;

/** Someone in a settlement who offers jobs. */
export const JobGiverSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  site: IdSchema,
  text: z.string().min(1),
});
export type JobGiver = z.infer<typeof JobGiverSchema>;

/** Both worlds' jobs (data/content/chrome/jobs.json and magic-world.json). */
export const JobsContentSchema = z.strictObject({
  givers: z.array(JobGiverSchema),
  jobs: z.array(JobSchema),
});
export type JobsContent = z.infer<typeof JobsContentSchema>;
