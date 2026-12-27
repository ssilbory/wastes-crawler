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

/** Foes who come with a road line's own: how many for a full crew, and their own loot. */
export const WastesFollowersSchema = WastesEncounterSchema.pick({
  kind: true,
  id: true,
  count: true,
  bullets: true,
  scrap: true,
  fuel: true,
});

/** A line of a map's table, which can hold a captive and bring a group of several kinds. */
export const WastesRoadLineSchema = WastesEncounterSchema.extend({
  /** 0 is never met: a line kept so that older saves, which name lines by place, find their foes. */
  weight: z.int().min(0),
  captive: IdSchema.optional(),
  followers: z.array(WastesFollowersSchema).min(1).optional(),
  /** Its own foe leads the followers, whatever part that kind plays elsewhere. */
  leads: z.literal(true).optional(),
  /** A pack of one kind made for a full crew, and sized to a smaller one as followers are. */
  pack: z.literal(true).optional(),
});
export type WastesRoadLine = z.infer<typeof WastesRoadLineSchema>;

/** How many of a line's own foe come, and of each of its followers, in the line's order. */
export const GroupCountSchema = z.strictObject({
  count: z.int().min(1),
  followers: z.array(z.int().min(0)).optional(),
});
export type GroupCount = z.infer<typeof GroupCountSchema>;

/** Groups of foes on the road (Sam's call, Mixed groups). */
export const GroupRulesSchema = z
  .strictObject({
    /** The operators a group is made for, and with magic on. */
    fullCrew: z.int().min(1),
    magicCrew: z.int().min(1),
    /** This many operators or fewer meet a group's main foe alone. */
    aloneCrew: z.int().min(0),
    /**
     * Foes drawn with no 1 in N check first (noise, scavenging): each line's weight in percent, but
     * for vehicles and captives, whose weights make up for how much rarer groups made the checks.
     */
    uncheckedFoot: z.int().min(100),
    /** What a kind is called in a group, by "kind:id", where its own name with an "s" won't do. */
    names: z.record(
      z.string(),
      z.strictObject({ one: z.string().min(1), many: z.string().min(1) }),
    ),
  })
  .refine((g) => Math.min(g.fullCrew, g.magicCrew) > g.aloneCrew, 'a full crew is more than alone');
