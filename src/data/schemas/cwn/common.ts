import { z } from 'zod';
import { DiceSchema, IdSchema } from '../common.ts';

/** Where a record came from in vendor/cwn-srd/: the SRD's section number, such as 3.4.2. */
export const CwnSourceSchema = z.strictObject({
  /** An SRD section, or "house" for Sam's own magic (8g; docs/rules-adaptation.md). */
  section: z.string().regex(/^(?:\d+\.\d+\.\d+(?:\.\d+)?|house)$/),
});
export type CwnSource = z.infer<typeof CwnSourceSchema>;

export const cwnRecordBase = {
  id: IdSchema,
  name: z.string().min(1),
  source: CwnSourceSchema,
};

/** CWN 2.4.6.3: the Trauma Die rolled on a hit, and the multiplier for a Traumatic Hit. */
export const TraumaSchema = z.strictObject({
  die: DiceSchema,
  rating: z.int().min(1),
});
export type Trauma = z.infer<typeof TraumaSchema>;

/** CWN 2.4.6.4: Shock damage on a miss, against a Melee AC up to maxAc; null maxAc hits any AC. */
export const CwnShockSchema = z.strictObject({
  damage: z.int().min(0),
  maxAc: z.int().min(10).nullable(),
});
export type CwnShock = z.infer<typeof CwnShockSchema>;

/** A weapon's normal and maximum range, in meters (CWN 3.4.1). */
export const RangeSchema = z.strictObject({
  normal: z.int().min(1),
  max: z.int().min(1),
});
export type Range = z.infer<typeof RangeSchema>;
