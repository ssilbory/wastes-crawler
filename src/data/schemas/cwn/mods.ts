import { z } from 'zod';
import { cwnRecordBase } from './common.ts';

/** 3.3.4 and 3.4.5: an armor or weapon mod, built with Fix alone, at a dollar price. */
export const GearModSchema = z.strictObject({
  ...cwnRecordBase,
  fix: z.int().min(0),
  cost: z.int().positive(),
  /** Special components it takes to build (2.8.2). */
  components: z.int().min(0),
  text: z.string().min(1),
});
export type GearMod = z.infer<typeof GearModSchema>;

/** 3.8.2: a drone mod, built with Fix and Drive, priced as a share of the drone's base cost. */
export const DroneModSchema = z.strictObject({
  ...cwnRecordBase,
  fix: z.int().min(0),
  drive: z.int().min(0),
  costPercent: z.int().min(1),
  text: z.string().min(1),
});
export type DroneMod = z.infer<typeof DroneModSchema>;

/** 3.6.6: a cyberware mod, built with Fix and Heal, priced as a share of the system's cost. */
export const CyberModSchema = z.strictObject({
  ...cwnRecordBase,
  fix: z.int().min(0),
  heal: z.int().min(0),
  costPercent: z.int().min(1),
  components: z.int().min(0),
  text: z.string().min(1),
});
export type CyberMod = z.infer<typeof CyberModSchema>;
