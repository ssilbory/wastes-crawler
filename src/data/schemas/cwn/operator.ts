import { z } from 'zod';
import { AttributeSchema, IdSchema } from '../common.ts';

/**
 * 2 added cyber, syndromes, and Alienation (phase 3); 3 drones (phase 4); 4 vehicles (phase 5);
 * 5 advancement (phase 6e); 6 cyberdecks and programs (phase 7a); 7 the magic flag (phase 8a);
 * 8 spells known and prepared (phase 8b); 9 spirit designs (phase 8c); 10 Graced arts (phase 8d);
 * 11 a memory stick for every Hacker.
 */
export const OPERATOR_SCHEMA_VERSION = 11;

/** A summoner's spirit, designed to be summoned (6.2.3.1 steps 2 to 5): its nature, form, and powers. */
export const SpiritDesignSchema = z.strictObject({
  id: IdSchema,
  /** The nature, as the player names it: Fire, Streets, Night. */
  name: z.string().trim().min(1).max(40),
  form: IdSchema,
  powers: z.array(IdSchema),
});
export type SpiritDesign = z.infer<typeof SpiritDesignSchema>;

const ScoresSchema = z.strictObject({
  str: z.int().min(3).max(18),
  dex: z.int().min(3).max(18),
  con: z.int().min(3).max(18),
  int: z.int().min(3).max(18),
  wis: z.int().min(3).max(18),
  cha: z.int().min(3).max(18),
});

/** A mod fitted to gear (2.8.2), and the days it has gone without upkeep (2.8.3); none when kept up. */
export const FittedModSchema = z.strictObject({
  id: IdSchema,
  days: z.int().min(1).optional(),
  /** When it went on, counting every mod the crew has fitted: the newest lapse first. */
  seq: z.int().min(1).optional(),
  /** Special components paid for it, half of which stripping gives back. */
  paid: z.int().min(0).optional(),
  /** Thermal Charge's fights or Biostabilizing's try used (3.4.5, 3.3.4), and the minutes to rest. */
  used: z.strictObject({ times: z.int().min(1), minutes: z.int().min(1) }).optional(),
});
export type FittedMod = z.infer<typeof FittedModSchema>;

/** One line of an operator's gear: so many of an armor, weapon, or mission gear record. */
export const OperatorItemBaseSchema = z.strictObject({
  kind: z.enum(['armor', 'weapon', 'gear', 'deck']),
  id: IdSchema,
  quantity: z.int().min(1),
  /** Marks one modded weapon or suit of armor, a line of its own (quantity 1). */
  serial: z.string().min(1).optional(),
  /** Mods fitted to it (3.3.4, 3.4.5). */
  mods: z.array(FittedModSchema).optional(),
});

/** A modded unit has a serial, and a serial marks a single unit. */
export const OperatorItemSchema = OperatorItemBaseSchema.superRefine((item, ctx) => {
  if ((item.mods ?? []).length > 0 && item.serial === undefined)
    ctx.addIssue({ code: 'custom', message: 'a modded item needs a serial', path: ['serial'] });
  if (item.serial !== undefined && item.quantity !== 1)
    ctx.addIssue({ code: 'custom', message: 'a serial marks one item', path: ['quantity'] });
});
export type OperatorItem = z.infer<typeof OperatorItemSchema>;

/** A Chrome Wastes character (an operator, CWN 1.0.0), as saved. Derived numbers aren't stored. */
export const OperatorSchema = z.strictObject({
  version: z.literal(OPERATOR_SCHEMA_VERSION),
  id: IdSchema,
  name: z.string().trim().min(1).max(60),
  goal: z.string().max(200),
  level: z.int().min(1).max(10),
  xp: z.int().min(0),
  scores: ScoresSchema,
  /** Modifier bonuses past the score's own: Prodigy's +3 and All Natural's picks. */
  modifierBonuses: z.partialRecord(AttributeSchema, z.int().min(1).max(3)),
  /** 1.5.1: took the Underdog Rule's bonus Edge, so can't buy attribute boosts later. */
  underdog: z.boolean(),
  /**
   * Made with magic on (Sam's call, Chrome Wastes magic): may hold the magic Edges, the Cast and
   * Summon skills, and a race. Joins only games with magic on.
   */
  magic: z.boolean(),
  /** A mage's spells learned (6.1.3.1), and those prepared for casting. */
  spells: z.array(IdSchema),
  prepared: z.array(IdSchema),
  /** A summoner's spirit designs (Sam's call: made at the rig, summoned from the list). */
  designs: z.array(SpiritDesignSchema),
  /** A Graced's arts bought (6.3.1); of the Alacrity series, only the highest held. */
  arts: z.array(IdSchema),
  /** The skill Arcane Skill improves, once it's bought. */
  artSkill: IdSchema.nullable(),
  /** Arts the player has let go dark to make room for cyber (6.3.2; Sam's call). */
  darkArts: z.array(IdSchema),
  background: IdSchema,
  skills: z.record(IdSchema, z.int().min(0).max(4)),
  edges: z.array(IdSchema).min(2).max(3),
  /** The attribute Prodigy raised to 18, if taken. */
  prodigy: AttributeSchema.nullable(),
  foci: z.array(z.strictObject({ id: IdSchema, level: z.int().min(1).max(2) })),
  /** Installed cyber systems (3.6.7), each with any implant complication (3.6.1.1). */
  cyber: z.array(
    z.strictObject({
      id: IdSchema,
      complication: IdSchema.nullable(),
      /** Mods fitted to the system (3.6.6); lost when it's taken out. */
      mods: z.array(FittedModSchema).optional(),
    }),
  ),
  /** Chrome syndromes taken (3.6.8.3). */
  syndromes: z.array(IdSchema),
  /** Current Alienation (3.6.8): never below what the installed cyber imposes. */
  alienation: z.int().min(0),
  maxHp: z.int().min(1),
  hp: z.int().min(0),
  /** The armor worn, if any: an armor record the operator carries. */
  worn: IdSchema.nullable(),
  /** The serial of the worn armor, when it's a modded suit. */
  wornSerial: z.string().min(1).optional(),
  inventory: z.array(OperatorItemSchema),
  /** Dollars. */
  cash: z.int().min(0),
  /** Drones owned (3.8): each with its fittings, mounted guns, and hit points left. */
  drones: z.array(
    z.strictObject({
      model: IdSchema,
      fittings: z.array(IdSchema),
      weapons: z.array(IdSchema),
      hp: z.int().min(0),
      /** Bought with Drone Pilot's budget: can't be sold, and is rebuilt for free (1.6.2). */
      focusGear: z.boolean(),
      /** Mods fitted to the drone (3.8.2); lost when it's rebuilt. */
      mods: z.array(FittedModSchema).optional(),
    }),
  ),
  /** The cyberdeck in use (3.7.0), if any: one the operator carries. */
  deck: IdSchema.nullable(),
  /** Program Verbs and Subjects owned (4.3), and where they came from: the Hacker Edge's picks, bought, or written and kept up by the operator (4.3.2). */
  programs: z.array(
    z.strictObject({
      id: IdSchema,
      kind: z.enum(['verb', 'subject']),
      from: z.enum(['hacker', 'bought', 'written']),
    }),
  ),
  /** The programs loaded into the deck's Memory, by id. */
  loaded: z.array(IdSchema),
  /** Owned programs carried on memory sticks, separate from deck Memory and the rig library. */
  onStick: z.array(IdSchema).default([]),
  /** 2.7.1.4: skill points saved to spend later. */
  skillPoints: z.int().min(0),
  /** 2.7.1.6: points a Focus's bonus skill put toward a skill that didn't buy a level yet. */
  skillCredit: z.record(IdSchema, z.int().min(1)),
  /** 2.7.1.5: attribute boosts bought so far (at most five). */
  boosts: z.int().min(0).max(5),
  /** 2.7.1.6: Focus levels and Edges earned by levelling but not yet picked. */
  pendingFoci: z.int().min(0),
  pendingEdges: z.int().min(0),
  /** Vehicles owned (3.9): fittings, mounted guns, and hit points left (0 is disabled). */
  vehicles: z.array(
    z.strictObject({
      model: IdSchema,
      fittings: z.array(IdSchema),
      weapons: z.array(IdSchema),
      hp: z.int().min(0),
      /** Bought with Ace Driver's or Roamer's budget (1.6.2). */
      focusGear: z.boolean(),
    }),
  ),
});
export type Operator = z.infer<typeof OperatorSchema>;

/** The Chrome Wastes roster as stored. */
export const OperatorRosterSchema = z.strictObject({
  kind: z.literal('chrome-wastes-roster'),
  operators: z.array(z.unknown()),
});
