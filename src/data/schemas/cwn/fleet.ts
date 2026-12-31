// The crew's vehicles besides the rig (docs/rules-adaptation.md, Chrome Wastes: Kept vehicles).
import { z } from 'zod';
import { IdSchema } from '../common.ts';
import { AceModSchema } from './wastes-mods.ts';

/**
 * A kept vehicle: its SRD model, hit points (0 is disabled), fuel in its tank, its fault, and who
 * drives it and rides in it, by operator id. One with no driver is towed. Its mods and their
 * upkeep are kept as the rig's are; a garage changes its fittings and guns (Refits).
 */
export const FleetVehicleSchema = z.strictObject({
  uid: IdSchema,
  model: IdSchema,
  hp: z.int().min(0),
  fuel: z.number().min(0),
  /** One fault: it burns double fuel until a garage mends it. */
  fault: z.boolean(),
  driver: IdSchema.nullable().default(null),
  riders: z.array(IdSchema).default([]),
  fittings: z.array(IdSchema).default([]),
  weapons: z.array(IdSchema).default([]),
  mods: z.array(IdSchema).default([]),
  backlog: z.record(IdSchema, z.int().min(1)).default({}),
  /** Mods it came with, which need no upkeep: as the rig's factory mods. */
  factory: z.array(IdSchema).default([]),
  /** Special components paid for each mod, in mods' order. */
  paid: z.array(z.int().min(0)).optional(),
  /** When each mod went on, in mods' order (see FittedMod's seq). */
  seq: z.array(z.int().min(0)).optional(),
  /** Ace Driver 2's free mod on this vehicle (1.6.1). */
  ace: AceModSchema.optional(),
});
export type FleetVehicle = z.infer<typeof FleetVehicleSchema>;

/** What a garage charges for a kept vehicle, and the new ones it sells (Sam's calls, 2026-12-20). */
export const FleetRulesSchema = z.strictObject({
  /** Dollars a hit point repaired, before the map's markup: a quarter of 3.9.1's $200. */
  repairPerHp: z.int().min(1),
  /** Mending the fault: this percent of the model's list price. */
  mendPercent: z.int().min(1).max(100),
  /** The SRD models every garage sells, new and bare, at list price (3.9.0). */
  models: z.array(IdSchema).min(1),
});
export type FleetRules = z.infer<typeof FleetRulesSchema>;
