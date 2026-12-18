// A Chrome Wastes night at camp (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Camp): the
// jobs an operator can take, a plan giving each a job, and the content's numbers for the checks.
import { z } from 'zod';
import { DiceSchema, IdSchema } from '../common.ts';

export const CampJobSchema = z.enum(['sleep', 'watch', 'rig', 'scavenge', 'patch', 'mod']);
export type CampJob = z.infer<typeof CampJobSchema>;

/** Each operator's job for the night, by operator id. */
export const CampPlanSchema = z.record(IdSchema, CampJobSchema);
export type CampPlan = z.infer<typeof CampPlanSchema>;

/** The numbers behind a night's job checks (data/content/chrome/wastes.json). */
export const CampContentSchema = z.strictObject({
  /** The job checks' difficulty before the map's depth is added. */
  difficulty: z.int().min(2),
  /** Scrap a successful scavenge finds. */
  scrap: DiceSchema,
  /** A scavenge total this high also finds fuel, this many units. */
  fuelAt: z.int().min(2),
  fuel: z.number().positive(),
  /** Eighths of a day a party on foot spends searching a hex for scrap. */
  searchSteps: z.int().min(1),
  /** A scavenge failed by this much or more draws an encounter. */
  failBy: z.int().min(1),
  /** What a watcher's Notice must meet against machines, which have no Sneak. */
  machineSneak: z.int().min(2),
});
export type CampContent = z.infer<typeof CampContentSchema>;
