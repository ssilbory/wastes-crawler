import { z } from 'zod';
import { DiceSchema } from '../common.ts';
import { CwnShockSchema, cwnRecordBase } from './common.ts';

/** 6.1.1: how long Effort stays Committed. Spells listed "Scene/Day" offer both. */
export const EffortCommitSchema = z.enum(['none', 'scene', 'day']);
export type EffortCommit = z.infer<typeof EffortCommitSchema>;

/** CWN 6.1.3.5. */
export const SpellSchema = z.strictObject({
  ...cwnRecordBase,
  effort: z.array(EffortCommitSchema).min(1),
  duration: z.enum(['instant', 'scene', 'round-per-level', 'concentration']),
  text: z.string().min(1),
});
export type Spell = z.infer<typeof SpellSchema>;

/** CWN 6.1.3.3: a d20 band on the overcasting table; null for an open end ("1-", "20+"). */
export const OvercastSchema = z.strictObject({
  id: z.string().regex(/^\d+(?:-\d+|-or-less|-or-more)$/),
  min: z.int().nullable(),
  max: z.int().nullable(),
  text: z.string().min(1),
});
export type Overcast = z.infer<typeof OvercastSchema>;

/** CWN 6.2.7: a spirit's manifestation. */
export const SpiritFormSchema = z.strictObject({
  ...cwnRecordBase,
  kind: z.enum(['spirit', 'physical']),
  tier: z.int().min(1).max(3),
  hitDice: z.int().min(1),
  hp: z.int().min(1),
  /** Spirit Forms can only be harmed by unarmed attacks, spells, magic weapons, fire, or other energies. */
  ac: z.int().min(10),
  traumaTarget: z.int().min(6),
  /** Null for "None": only Physical Forms with Violent Will can fight. */
  attack: z.int().nullable(),
  damage: DiceSchema.nullable(),
  shock: CwnShockSchema.nullable(),
  move: z.int().min(1),
  skill: z.int(),
  save: z.int().min(2),
  minLevel: z.int().min(1).max(10),
  /** A house road form (8g): it keeps pace with vehicles, and its attacks harm them as heavy weapons. */
  road: z.boolean().optional(),
});
export type SpiritForm = z.infer<typeof SpiritFormSchema>;

/** CWN 6.2.8. */
export const SpiritPowerSchema = z.strictObject({
  ...cwnRecordBase,
  text: z.string().min(1),
});
export type SpiritPower = z.infer<typeof SpiritPowerSchema>;

/** CWN 6.3.1.1. */
export const GracedArtSchema = z.strictObject({
  ...cwnRecordBase,
  cost: z.int().min(1),
  text: z.string().min(1),
});
export type GracedArt = z.infer<typeof GracedArtSchema>;

/** CWN 6.3.1: art points gained at each level. */
export const ArtPointsSchema = z.strictObject({
  id: z.string().regex(/^level-\d+$/),
  level: z.int().min(1).max(10),
  points: z.int().min(0),
});
export type ArtPoints = z.infer<typeof ArtPointsSchema>;
