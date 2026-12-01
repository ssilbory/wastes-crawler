import { z } from 'zod';
import { cwnRecordBase } from './common.ts';

/** CWN 3.6.7: a cyber system, with its body type, concealment (3.6.3), and permanent System Strain. */
export const CyberwareSchema = z.strictObject({
  ...cwnRecordBase,
  cost: z.int().positive(),
  /** Medical cyber (3.6.7.6) has no type. */
  type: z.enum(['body', 'head', 'skin', 'limb', 'sensory', 'nerve', 'none']),
  /** The table's "Obvious" (Medusa Implant) reads as Sight, the most blatant of 3.6.3's levels. */
  concealment: z.enum(['medical', 'touch', 'sight']),
  strain: z.number().min(0),
  description: z.string().min(1),
});
export type Cyberware = z.infer<typeof CyberwareSchema>;

/** CWN 3.6.1: implant surgery's cost, recovery time, and difficulty, by the system's Strain. */
export const InstallTierSchema = z.strictObject({
  id: z.string().regex(/^tier-\d$/),
  minStrain: z.number().min(0),
  /** Null for the open-ended top tier. */
  maxStrain: z.number().min(0).nullable(),
  cost: z.int().positive(),
  recovery: z.strictObject({
    amount: z.int().positive(),
    unit: z.enum(['hour', 'day', 'week', 'month']),
  }),
  difficulty: z.int().min(2),
});
export type InstallTier = z.infer<typeof InstallTierSchema>;

/** CWN 3.6.1.1: a d12 implant complication. */
export const ComplicationSchema = z.strictObject({
  ...cwnRecordBase,
  roll: z.int().min(1).max(12),
  text: z.string().min(1),
});
export type Complication = z.infer<typeof ComplicationSchema>;

/** CWN 3.6.8.3: a chrome syndrome and how much it raises the Alienation maximum. */
export const ChromeSyndromeSchema = z.strictObject({
  ...cwnRecordBase,
  /** "unable to hold back". */
  summary: z.string().min(1),
  maxBonus: z.int().min(1),
  text: z.string().min(1),
  effect: z.string().min(1),
});
export type ChromeSyndrome = z.infer<typeof ChromeSyndromeSchema>;
