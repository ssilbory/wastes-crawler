// A Chrome Wastes crew split in two (docs/rules-adaptation.md, Chrome Wastes: Leaving the rig): a
// party on foot and the parked rig with whoever stayed; and the encounters each can have waiting.
import { z } from 'zod';
import { IdSchema } from '../common.ts';
import { RideSchema } from './hideouts.ts';
import { GroupCountSchema } from './wastes-foes.ts';
import { FindsSchema } from './wastes-stash.ts';

export const EncounterSchema = z.strictObject({
  entry: z.int().min(0),
  ...GroupCountSchema.shape,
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
  /** A vehicle raid: the held camp driven into, whose defenders these are (Vehicle raids). */
  raid: IdSchema.optional(),
});
export type Encounter = z.infer<typeof EncounterSchema>;

/** What the last night brought the parked rig. */
export const RigNightSchema = z.strictObject({
  event: z.enum(['quiet', 'attacked', 'robbed']),
  /** The map's table line that came, or null when none fought. */
  entry: z.int().min(0).nullable(),
  /** How many came, where a group did. */
  came: GroupCountSchema.optional(),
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
  /** The latest night before it that was not quiet, and the day it ended on. */
  trouble: RigNightSchema.extend({ day: z.int().min(1) })
    .nullable()
    .default(null),
  /** The day the player last read the rig's news. */
  newsRead: z.int().min(0).default(0),
  /** A vehicle taken from a raider camp, on its way to the rig with the party. */
  ride: RideSchema.nullable().default(null),
  /** The kept vehicle the party left the rig in, by uid; null on foot (Kept vehicles). */
  vehicle: IdSchema.nullable().default(null),
});
export type Away = z.infer<typeof AwaySchema>;

/** Play moved from a lost or beaten party to the rig: kept until the player has read it. */
export const HandoverSchema = z.strictObject({
  /** The beaten party's survivors, brought in by those at the rig; none of a dead one. */
  brought: z.array(z.string()),
  /** The hired guards who went on foot with a party none of whom came back. */
  guardsLost: z.array(z.string()).default([]),
  /** What the party carried, and lost. */
  bullets: z.int().min(0),
  scrap: z.int().min(0),
  fuel: z.number().min(0),
  components: z.int().min(0).default(0),
  /** Dollars' worth of cyber supplies. */
  supplies: z.int().min(0).default(0),
  remoteLinks: z.int().min(0).default(0),
  implants: z.int().min(0).default(0),
  /** Magic items linked to no survivor. */
  magic: z.int().min(0).default(0),
  grimoires: z.int().min(0).default(0),
  /** Fittings and guns taken off vehicles. */
  parts: z.int().min(0).default(0),
  /** Paydata no survivor holds. */
  paydata: z.int().min(0).default(0),
  cargo: z.array(z.string()),
  /** The kept vehicle the party was in, by SRD model, lost with it. */
  vehicle: IdSchema.nullable().default(null),
});
export type Handover = z.infer<typeof HandoverSchema>;
