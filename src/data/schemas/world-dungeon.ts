// The party underground in a world save: position, charts, and light.
import { z } from 'zod';
import { IdSchema } from './common.ts';
import { CellSchema, FacingSchema } from './dungeon-content.ts';
import { DoorStateSchema } from './chest-state.ts';

/** The party underground: where it stands, which way it faces, and the cells it has seen. */
export const DungeonStateSchema = z.strictObject({
  dungeon: IdSchema,
  level: IdSchema,
  at: CellSchema,
  facing: FacingSchema,
  /** Seen cells ("x,y") by level, for the automap. */
  seen: z.record(IdSchema, z.array(z.string())),
  /** Exploration turns since the party came down (SRD 2.13.2). */
  turn: z.int().min(0),
  /** Steps toward the next turn: 12 make one. */
  steps: z.int().min(0),
  /** Secret door edges ("x,y,n" or "x,y,w") found, by level. */
  found: z.record(IdSchema, z.array(z.string())),
  /** Walls dug through with The Burrower Below, by level, keyed as `found` is. */
  dug: z.record(IdSchema, z.array(z.string())),
  /** Secret door edges the party has had its free look at, by level. */
  glimpsed: z.record(IdSchema, z.array(z.string())),
  /** Traps the party knows of or has disarmed, by level and cell. */
  traps: z.record(IdSchema, z.record(z.string(), z.enum(['noticed', 'disarmed']))),
  /** Message squares already read, by level. */
  read: z.record(IdSchema, z.array(z.string())),
  /** Apprehending the Arcane Form: whose sight it is, and the turn it fades. */
  sight: z.strictObject({ member: z.string().min(1), until: z.int().min(0) }).nullable(),
  /** Magical squares the party has sensed with it, by level, as "x,y". */
  sensed: z.record(IdSchema, z.array(z.string())),
  /** What Query the Skull has said lies where, by level and cell (skull-locate.ts). */
  located: z.record(IdSchema, z.record(z.string(), z.enum(['boss', 'vault', 'hoard']))),
  /** The stairs Query the Skull has named, by level, as "x,y" (skull-stairs.ts). */
  stairs: z.record(IdSchema, z.array(z.string())),
  /** Locked doors the party has reached this visit, by level and edge (dungeon/doors.ts). */
  doors: z.record(IdSchema, z.record(z.string(), DoorStateSchema)).optional(),
});
export type DungeonState = z.infer<typeof DungeonStateSchema>;

/**
 * What the party knows of a dungeon it has left, kept for its next visit (docs/rules-adaptation.md,
 * Dungeon exploration: Charts), with a fingerprint of the layout it was made on.
 */
export const DungeonChartSchema = DungeonStateSchema.pick({
  seen: true,
  found: true,
  glimpsed: true,
  sensed: true,
  located: true,
  stairs: true,
}).extend({
  layout: z.string().min(1),
  traps: z.record(IdSchema, z.record(z.string(), z.literal('noticed'))),
});
export type DungeonChart = z.infer<typeof DungeonChartSchema>;

const ResourceDieSchema = z.union([0, 4, 6, 8, 10, 12].map((n) => z.literal(n)));

/** The party's light (docs/rules-adaptation.md, Resource dice and Dungeon exploration). */
export const LightSchema = z.strictObject({
  /** What is burning, if anything. */
  lit: z.enum(['torch', 'lantern']).nullable(),
  /** The die of the torch in hand, 0 for none. */
  torch: ResourceDieSchema,
  /** The oil left in the party's lantern. */
  lantern: ResourceDieSchema,
  /** Torches drawn from Dungeoneering Kits and not yet burned. */
  kitTorches: z.int().min(0),
  /** The kits have been restocked in town since they were last drawn on. */
  kitsReady: z.boolean(),
});
export type Light = z.infer<typeof LightSchema>;
