import { z } from 'zod';
import { IdSchema } from '../common.ts';
import { cwnRecordBase } from './common.ts';

/** 3.7.0: a cyberdeck's Bonus Access, Memory, Shielding, CPU, and Encumbrance. */
export const CyberdeckSchema = z.strictObject({
  ...cwnRecordBase,
  cost: z.int().positive(),
  access: z.int().min(0),
  memory: z.int().min(0),
  shielding: z.int().min(0),
  cpu: z.int().min(0),
  encumbrance: z.int().min(0),
});
export type Cyberdeck = z.infer<typeof CyberdeckSchema>;

export const SubjectTypeSchema = z.enum(['avatar', 'data', 'device', 'cyber', 'program']);
export type SubjectType = z.infer<typeof SubjectTypeSchema>;

/** 4.3.3: a program Subject: what a Verb acts on. */
export const ProgramSubjectSchema = z.strictObject({
  ...cwnRecordBase,
  cost: z.int().positive(),
  type: SubjectTypeSchema,
  text: z.string().min(1),
});
export type ProgramSubject = z.infer<typeof ProgramSubjectSchema>;

/** 4.3.4: a program Verb: the Subject types it works on, its Access cost, and its check modifier. */
export const ProgramVerbSchema = z.strictObject({
  ...cwnRecordBase,
  cost: z.int().positive(),
  targets: z.array(SubjectTypeSchema).min(1),
  access: z.int().min(0),
  /** The table's asterisk: the program ends itself once it has run (read as Immediate, 3.7.0). */
  immediate: z.boolean(),
  /** Added to the skill check; null for Verbs that make none (Defend). */
  checkMod: z.int().nullable(),
  text: z.string().min(1),
});
export type ProgramVerb = z.infer<typeof ProgramVerbSchema>;

/** 4.4.1: a Demon program: command lines, hit points, and skill bonus. */
export const DemonSchema = z.strictObject({
  ...cwnRecordBase,
  cost: z.int().positive(),
  lines: z.int().min(1),
  hp: z.int().min(1),
  skill: z.int().min(0),
});
export type Demon = z.infer<typeof DemonSchema>;

/** 4.4.2: a human watchdog hacker. */
export const WatchdogSchema = z.strictObject({
  ...cwnRecordBase,
  hitDice: z.int().min(1),
  program: z.int().min(0),
  int: z.int(),
  /** Monthly salary; null for those no one can hire. */
  salary: z.int().positive().nullable(),
});
export type Watchdog = z.infer<typeof WatchdogSchema>;

/** 4.5.0: a network server and its limits. */
export const NetworkServerSchema = z.strictObject({
  ...cwnRecordBase,
  cost: z.int().positive(),
  nodes: z.int().min(0),
  barriers: z.int().min(0),
  demons: z.int().min(0),
  /** How many Demons can act in one node. */
  demonsPerNode: z.int().min(0),
});
export type NetworkServer = z.infer<typeof NetworkServerSchema>;

export const ProgramIdSchema = IdSchema;
