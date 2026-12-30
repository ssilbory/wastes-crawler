import { z } from 'zod';
import { IdSchema } from '../common.ts';
import { VehicleFittingSchema, VehicleModSchema, VehicleSizeSchema } from './vehicles.ts';

/**
 * What a vehicle fitting does, from its 3.9.2 text (data/content/chrome/vehicle-rules.json).
 * Fittings not listed fit once and change nothing the game tracks yet.
 */
export const VehicleFittingRuleSchema = z.strictObject({
  id: IdSchema,
  max: z.literal('unlimited').optional(),
  /** Overrides the table's minimum size (a Medium limpet needs a Large carrier). */
  minSize: VehicleSizeSchema.optional(),
  /** Field Portable is only for Small or Medium vehicles. */
  maxSize: VehicleSizeSchema.optional(),
  armor: z.int().min(1).optional(),
  hpPercent: z.int().min(1).optional(),
  crewBySize: z.record(VehicleSizeSchema, z.int().min(1)).optional(),
  hardpoints: z.int().min(1).optional(),
  /** Ram Plate (Sam's call): halves the ram damage the vehicle takes when it does the ramming. */
  ramPlate: z.literal(true).optional(),
  /** Offroad Package: keeps the rig's full pace off the highway (Sam's call, Speed). */
  offroad: z.literal(true).optional(),
  /** Shown in place of the SRD's text where a house limit makes that wrong. */
  text: z.string().min(1).optional(),
  /** What the fitting offers a party: a place to live, a workshop, or a clinic. */
  service: z.enum(['living-quarters', 'tool-rack', 'medbay']).optional(),
});
export type VehicleFittingRule = z.infer<typeof VehicleFittingRuleSchema>;

const MountSchema = z.strictObject({
  power: z.int().min(0),
  mass: z.int().min(0),
  minSize: VehicleSizeSchema,
});

const BySizeSchema = z.record(VehicleSizeSchema, z.int());

/**
 * What a vehicle mod does to the numbers the game tracks, from its 3.9.4 text, or from Sam's
 * call for the house tiers. Mods not listed change nothing the game tracks yet.
 */
export const VehicleModRuleSchema = z.strictObject({
  id: IdSchema,
  /** Drone Hub: twice on Large vehicles. Otherwise a mod goes on once (3.9.4). */
  maxBySize: z.partialRecord(VehicleSizeSchema, z.int().min(1)).optional(),
  /** A house tier needs the tier before it. */
  requires: IdSchema.optional(),
  armor: z.int().optional(),
  ac: z.int().optional(),
  speed: z.int().optional(),
  hp: z.int().optional(),
  /** A share of the base HP, rounded up: +25% for Reinforced Chassis, -20% for Ultralight. */
  hpPercent: z.int().optional(),
  mass: z.int().optional(),
  massBySize: BySizeSchema.optional(),
  /** A share of the base Mass, rounded up: -20% for Upgraded Speed. */
  massPercent: z.int().optional(),
  power: z.int().optional(),
  powerBySize: BySizeSchema.optional(),
  crewBySize: BySizeSchema.optional(),
  /** Supplementary Tanks: days of driving on a tank (see fuel). */
  supplementaryTanks: z.literal(true).optional(),
});
export type VehicleModRule = z.infer<typeof VehicleModRuleSchema>;

/** The authored vehicle rules: fittings, gun mounts, fuel, and the party's rig (Sam's calls). */
export const VehicleRulesSchema = z.strictObject({
  fittings: z.array(VehicleFittingRuleSchema),
  /** Fittings the SRD doesn't have (Sam's calls), in its 3.9.2 shape. */
  houseFittings: z.array(VehicleFittingSchema),
  mods: z.array(VehicleModRuleSchema),
  /** Mods the SRD doesn't have: the rig's chassis and engine tiers (Sam's calls). */
  houseMods: z.array(VehicleModSchema),
  /** The Power and Mass a mounted gun takes, by size; the SRD lists none (3.9.3). */
  mounts: z.strictObject({
    rifle: MountSchema,
    heavy: MountSchema,
    vehicle: MountSchema,
    /** Guns only some vehicles can carry, such as the Main Tank Gun on tanks. */
    only: z.array(z.strictObject({ weapon: IdSchema, vehicles: z.array(IdSchema).min(1) })),
  }),
  /** Changing fittings and mounted guns at a garage (Sam's calls, 2026-12-20 and 2026-12-30). */
  refit: z.strictObject({
    /** Days each part takes to put on or take off (vendor/cwn-srd/ 3.9.2). */
    days: z.int().min(1),
    /** What a garage pays for a part: this percent of its list price. */
    salePercent: z.int().min(0).max(100),
    /** Fittings garages sell: those that change something the game tracks. */
    fittings: z.array(IdSchema),
    /** Guns garages sell and mount. */
    guns: z.array(IdSchema),
    /** Guns garages don't sell, but mount if one of the crew brings theirs. */
    crewGuns: z.array(IdSchema),
  }),
  /** Days of driving on a tank, without and with the Supplementary Tanks mod. */
  fuel: z.strictObject({ tankDays: z.int().min(1), supplementaryTankDays: z.int().min(1) }),
  /**
   * The rig a new game starts with unless the crew builds its own (Sam's call, 9c), and what they
   * may build it from: these models, on this many dollars plus what the operators chip in.
   */
  rigBudget: z.strictObject({ dollars: z.int().min(0), models: z.array(IdSchema).min(1) }),
  rig: z.strictObject({
    name: z.string().min(1),
    model: IdSchema,
    fittings: z.array(IdSchema),
    weapons: z.array(IdSchema),
    /** Factory mods the stock rig comes with, such as Supplementary Tanks (vendor/cwn-srd/ 3.9.4). */
    mods: z.array(IdSchema).default([]),
  }),
});
export type VehicleRules = z.infer<typeof VehicleRulesSchema>;
