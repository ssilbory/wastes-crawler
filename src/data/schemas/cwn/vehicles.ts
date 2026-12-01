import { z } from 'zod';
import { cwnRecordBase } from './common.ts';

export const VehicleSizeSchema = z.enum(['small', 'medium', 'large']);
export type VehicleSize = z.infer<typeof VehicleSizeSchema>;

/** CWN 3.9.0: a vehicle model. */
export const VehicleSchema = z.strictObject({
  ...cwnRecordBase,
  cost: z.int().positive(),
  /** @: needs a Contact or a related adventure. */
  restricted: z.boolean(),
  speed: z.int(),
  /** Subtracted from damage (2.4.8); 0 for the "*" and "**" vehicles, whose immunity stands in. */
  armor: z.int().min(0),
  /** "*": harmed only by Heavy weapons or ones that make Traumatic Hits on vehicles; "**": a tank. */
  immunity: z.enum(['none', 'heavy-only', 'tank']),
  traumaTarget: z.int().min(6),
  ac: z.int().min(10),
  hp: z.int().min(1),
  crew: z.int().min(1),
  power: z.int().min(0),
  mass: z.int().min(0),
  size: VehicleSizeSchema,
  hardpoints: z.int().min(0),
  description: z.string().min(1),
});
export type Vehicle = z.infer<typeof VehicleSchema>;

/** CWN 3.9.2: a vehicle fitting. Power Systems add Power, shown as a negative cost. */
export const VehicleFittingSchema = z.strictObject({
  ...cwnRecordBase,
  /** Dollars; Cargo Space costs nothing. */
  cost: z.int().min(0),
  power: z.int(),
  mass: z.int().min(0),
  minSize: VehicleSizeSchema,
  text: z.string().min(1),
});
export type VehicleFitting = z.infer<typeof VehicleFittingSchema>;

/** 3.9.4: a vehicle mod, built with Fix and Drive, priced as a share of the vehicle's base cost. */
export const VehicleModSchema = z.strictObject({
  ...cwnRecordBase,
  fix: z.int().min(0),
  drive: z.int().min(0),
  costPercent: z.int().min(1),
  /** Special components it takes to build (2.8.2). */
  components: z.int().min(0),
  text: z.string().min(1),
});
export type VehicleMod = z.infer<typeof VehicleModSchema>;
