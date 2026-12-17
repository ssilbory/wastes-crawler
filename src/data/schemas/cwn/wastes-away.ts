// A Chrome Wastes crew split in two (docs/rules-adaptation.md, Chrome Wastes: Leaving the rig): a
// party on foot and the parked rig with whoever stayed; and the encounters each can have waiting.
import { z } from 'zod';
import { IdSchema } from '../common.ts';
import { FindsSchema } from './wastes-stash.ts';

export const EncounterSchema = z.strictObject({
  entry: z.int().min(0),
  count: z.int().min(1),
  hostile: z.boolean(),
  /** Seen coming by a scout: the fight opens at far range. */
  scouted: z.boolean(),
  /** Pursuers who caught the rig, or foes who stopped it: no more running. */
  caught: z.boolean().default(false),
  /** A hired guard was there when a volley stopped the rig: thieves take less, even if they fell. */
  guarded: z.boolean().optional(),
  /** Foes who came at the camp in the night: seen by the watch, or not (Sam's call, Camp). */
  ambush: z.enum(['spotted', 'surprised']).optional(),
  /** Whose it is while the crew is split; missing means the party's. */
  group: z.enum(['party', 'rig']).optional(),
});
export type Encounter = z.infer<typeof EncounterSchema>;

/** What the last night brought the parked rig. */
export const RigNightSchema = z.strictObject({
  event: z.enum(['quiet', 'attacked', 'robbed']),
  /** The map's table line that came, or null when none fought. */
  entry: z.int().min(0).nullable(),
  /** How a fight went for guards alone at the rig: which of them died, and which ran, by name. */
  guards: z
    .strictObject({
      result: z.enum(['won', 'lost', 'stalled']),
      fell: z.array(z.string()),
      ran: z.array(z.string()),
    })
    .optional(),
  /** What thieves took. */
  fuel: z.number().min(0),
  bullets: z.int().min(0),
  scrap: z.int().min(0),
});
export type RigNight = z.infer<typeof RigNightSchema>;

export const AwaySchema = z.strictObject({
  /** Where the rig is parked, on the map the party is on. */
  rigAt: z.strictObject({ col: z.int().min(0), row: z.int().min(0) }),
  /** The operators who stayed with it, by id. */
  stayed: z.array(IdSchema),
  /** What the party carries: bullets, jerrycan fuel, and what it has picked up. */
  bullets: z.int().min(0),
  fuel: z.number().min(0),
  finds: FindsSchema,
  /** Nights the rig has stood parked. */
  nights: z.int().min(0),
  /** Whether those at the rig went without rest last night. */
  lostRest: z.boolean(),
  /** Foes at the rig, waiting for the party's own fight to end. */
  rigEncounter: EncounterSchema.nullable(),
  /** The party lost a fight and lived: those at the rig bring it back once nothing waits. */
  beaten: z.boolean().default(false),
  lastNight: RigNightSchema.nullable().default(null),
});
export type Away = z.infer<typeof AwaySchema>;
