import { z } from 'zod';
import { IdSchema } from '../common.ts';
import { CrawlLootSchema } from './crawl.ts';
import { WastesEncounterSchema } from './wastes-content.ts';

/** One rung of the boss ladder (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Bosses). */
export const LadderRungSchema = z.strictObject({
  id: IdSchema,
  /** The boss's own name and an SRD stat block, or none for a machine core. */
  boss: z.strictObject({ name: z.string().min(1), npc: IdSchema }).nullable(),
  /** A sentry-style core the crew must smash (the rogue AI). */
  core: IdSchema.nullable(),
  guards: WastesEncounterSchema,
  /** The crawl site the boss holds. */
  site: IdSchema,
  /** What the crew knows going in, and the intel the boss leaves for the next rung. */
  briefing: z.string().min(1),
  intel: z.string().min(1),
  loot: CrawlLootSchema,
});
export type LadderRung = z.infer<typeof LadderRungSchema>;

/** One world's ladder, bottom rung first, and what climbing it brings. */
export const LadderSchema = z.strictObject({
  rungs: z.array(LadderRungSchema).min(1),
  ending: z.strictObject({ title: z.string().min(1), text: z.array(z.string().min(1)).min(1) }),
});
export type Ladder = z.infer<typeof LadderSchema>;

/** The wastes' ladder, and the magical world's, or null while it has none. */
export const LadderContentSchema = z.strictObject({
  ...LadderSchema.shape,
  magic: LadderSchema.nullable(),
  /** 2.7.0: experience for beating a boss, and for clearing a site's foes. */
  xp: z.strictObject({ boss: z.int().min(0), clearedSite: z.int().min(0) }),
});
export type LadderContent = z.infer<typeof LadderContentSchema>;
