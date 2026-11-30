import { z } from 'zod';
import { DiceSchema } from '../common.ts';
import { CwnShockSchema, TraumaSchema, cwnRecordBase } from './common.ts';

/** A weapon line in a stat block, such as "Heavy Pistol (1d8, Trauma 1d6/x3, 8 mag)". */
export const NpcWeaponSchema = z.strictObject({
  name: z.string().min(1),
  damage: DiceSchema,
  trauma: TraumaSchema.nullable(),
  shock: CwnShockSchema.nullable(),
  magazine: z.int().min(1).nullable(),
  burst: z.boolean(),
  nonLethal: z.boolean(),
});
export type NpcWeapon = z.infer<typeof NpcWeaponSchema>;

/** CWN 5.3.0 to 5.6.0 stat blocks. */
export const NpcSchema = z.strictObject({
  ...cwnRecordBase,
  group: z.enum(['animals', 'security', 'gangers', 'hackers']),
  hitDice: z.int().min(1),
  hp: z.int().min(1),
  /** The "+N" after the hit points: the Damage Soak of the NPC's armor or cyber. */
  soak: z.int().min(0),
  /** Null when the NPC has only a melee attack bonus. */
  rangedAttack: z.int().nullable(),
  meleeAttack: z.int(),
  attacks: z.int().min(1),
  rangedAc: z.int().min(10),
  meleeAc: z.int().min(10),
  /** Null for "Wpn": damage comes from the weapons carried. */
  damage: DiceSchema.nullable(),
  traumaTarget: z.int().min(6),
  shock: CwnShockSchema.nullable(),
  shockNonLethal: z.boolean(),
  skill: z.int(),
  /** Meters per Move action. */
  move: z.int().min(1),
  save: z.int().min(2),
  morale: z.int().min(2).max(12),
  armor: z.string().min(1).nullable(),
  weapons: z.array(NpcWeaponSchema),
  /** Cyber, Edges, Foci, and other notes, as "Name: text". */
  traits: z.array(z.strictObject({ name: z.string().min(1), text: z.string() })),
});
export type Npc = z.infer<typeof NpcSchema>;
