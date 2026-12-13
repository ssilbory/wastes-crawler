// The party's members, NPCs, and mounts in a world save.
import { z } from 'zod';
import { IdSchema } from './common.ts';
import { DefaultPresetSchema } from './roster.ts';
import { CharacterSchema } from './character.ts';

/** A hireling or a freed captive in one of the party's NPC slots (docs/rules-adaptation.md). */
export const NpcSaveSchema = z.strictObject({
  id: z.string().min(1),
  kind: z.enum([
    'hireling',
    'captive',
    'escort',
    'undead',
    'beast',
    'summon',
    'tree',
    'companion',
    'pack',
    'thrall',
    'recruit',
  ]),
  /**
   * The mount type of a pack beast, the hireling type, captive id, escort quest id, the institution
   * a journeyman is bound for (Phase 22c), or the monster
   * id of an undead servant, a beast, a summoned servant (gone at dawn, Phase 18a), a woken tree, or
   * a Beastmaster's companion.
   */
  type: IdSchema,
  name: z.string().min(1),
  hp: z.int().min(0),
  maxHp: z.int().min(1),
  row: z.int().min(0).max(1),
  column: z.int().min(0).max(3),
  /** Failed a Morale check: leaves at the next town. */
  quitting: z.boolean(),
  /** A porter's or a pack beast's load. */
  inventory: CharacterSchema.shape.inventory,
  /** A hireling's share of loot taken since the party was last in town, in crowns (Phase 12). */
  owed: z.number().min(0),
  /** Crowns of the signing fee returned if they are let go alive in a settlement. */
  refund: z.number().min(0),
  /**
   * Who an undead servant, a beast, a summoned servant, a tree, or a companion answers to, by
   * member id.
   */
  master: z.string().optional(),
  /** A companion's hit dice, raised by Shared Vitality (1.5.4). */
  hitDice: z.int().min(1).optional(),
  /** The Beastmaster's Chosen Friend, who can't truly die while they live (1.5.4). */
  chosen: z.literal(true).optional(),
  /** A companion carrying its master above ground, out of the NPC slots (Mounts: Sam's call). */
  ridden: z.literal(true).optional(),
  /** A ridden companion that stepped down to go underground; ridden again on the surface. */
  remount: z.literal(true).optional(),
});
export type NpcSave = z.infer<typeof NpcSaveSchema>;

/** A party member's overland state; the character keeps its own schemaVersion. */
export const MemberSaveSchema = z.strictObject({
  id: z.string().min(1),
  character: z.unknown(),
  row: z.int().min(0).max(1),
  column: z.int().min(0).max(3),
  defaultAction: DefaultPresetSchema,
  dead: z.boolean(),
  frail: z.boolean(),
  hungry: z.boolean(),
  /** No water on a day in dry land (Sam's call: Water and fuel). */
  thirsty: z.boolean(),
  sleepless: z.boolean(),
  cold: z.boolean(),
  /** Slept a quarter today. */
  slept: z.boolean(),
  /** Spells cast and day Effort spent since the last night's recovery. */
  spellsCast: z.int().min(0),
  /** Spell points spent since the last night's recovery: the Invoker's (1.5.11). */
  pointsSpent: z.int().min(0),
  /** The Skinshifter's alternate form worn now, by index, until night or ended (1.5.15). */
  form: z.int().min(0).nullable(),
  effortDay: z.int().min(0),
  /** XP won while dead, granted when raised. */
  pendingXp: z.number().min(0).multipleOf(0.5),
  /** Revived by a Healer and unconscious until the next night passes (Phase 14d). */
  reviving: z.boolean(),
  /** Uses of limited arts since the last quarter of rest, by art id (Phase 15). */
  artUses: z.record(IdSchema, z.int().min(0)),
  /** The day of the member's last prayer at a temple or mortuary. */
  prayedDay: z.int().min(0).nullable(),
  /** The day Die Hard last kept the member up at 1 HP; it works once a day (1.6.0). */
  lastStandDay: z.int().min(0).nullable(),
  /** A Beastmaster's companion, sent away out of the party and ready to be called (1.5.4). */
  companion: NpcSaveSchema.nullable(),
  /** Hit points Feral Toughness adds to the maximum now, from the companion's hit dice (1.5.4). */
  toughness: z.int().min(0),
  /** Healers who have tried Purge Ailment on this Frailty, by member id: one try each. */
  purgeTries: z.array(z.string().min(1)),
  /** A lingering poison: a penalty and no natural healing until cured or saved off. */
  poisoned: z.boolean(),
  /** The disease carried, the nights since it was caught, and the night saves made against it. */
  disease: z
    .strictObject({ id: IdSchema, nights: z.int().min(0), saves: z.int().min(0) })
    .nullable(),
  /**
   * A spell read from a scroll outside a fight, theirs to cast this quarter at the scroll's caster
   * level (Phase 21: Scrolls outside fights).
   */
  unrolled: z
    .strictObject({ spell: IdSchema, level: z.int().min(1) })
    .nullable()
    .optional(),
});

/** A riding or war mount the party keeps outside the NPC slots (docs/rules-adaptation.md, Mounts). */
export const MountSaveSchema = z.strictObject({
  id: z.string().min(1),
  /** The mount type, from data/content/mount-rules.json. */
  type: IdSchema,
  name: z.string().min(1),
  hp: z.int().min(0),
  maxHp: z.int().min(1),
  /** The member who rides it, by id, or null when it goes unridden. */
  rider: z.string().nullable(),
  /** The gear it carries. */
  inventory: CharacterSchema.shape.inventory,
});
export type MountSave = z.infer<typeof MountSaveSchema>;
