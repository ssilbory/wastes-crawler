// Foes in the Chrome Wastes: a line of an encounter table, and the vehicles some of them ride.
import { z } from 'zod';
import { DiceSchema, IdSchema } from '../common.ts';

/**
 * Foes on the road: each vehicle (an SRD model with fittings and mounted guns) carries this many
 * of the line's foes, the first at the wheel. Only these lines bring road fights and chases.
 */
export const WastesRideSchema = z.strictObject({
  model: IdSchema,
  fittings: z.array(IdSchema),
  weapons: z.array(IdSchema),
  crew: z.int().min(1),
});
export type WastesRide = z.infer<typeof WastesRideSchema>;

/** One line of an encounter table: an SRD foe or a rogue machine, how many, and their loot. */
export const WastesEncounterSchema = z.strictObject({
  kind: z.enum(['npc', 'machine', 'creature']),
  id: IdSchema,
  /** A fixed number, or dice: of foes, or of vehicles for a line with a ride. */
  count: z.union([z.int().min(1), DiceSchema]),
  ride: WastesRideSchema.optional(),
  weight: z.int().min(1),
  /** Met only in games with magic on (mage foes in the wastes, Sam's call). */
  magic: z.boolean().optional(),
  /** Bullets and scrap each beaten foe leaves. */
  bullets: DiceSchema.nullable(),
  scrap: DiceSchema.nullable(),
  /** Fuel units in their tanks and cans. */
  fuel: DiceSchema.nullable(),
});
export type WastesEncounter = z.infer<typeof WastesEncounterSchema>;
