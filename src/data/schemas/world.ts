import { z } from 'zod';
import { ElementSchema, IdSchema } from './common.ts';
import { FactionStateSchema } from './faction-content.ts';
import { RegionSchema } from './overland-content.ts';
import { LootDiceSchema, ShopStateSchema } from './town-content.ts';
import { AlchemistStateSchema, BrewOrderSchema } from './alchemy-content.ts';
import { WizardOrderSchema, WizardStateSchema } from './wizard-content.ts';
import { ComponentTypeSchema } from './crafting-content.ts';
import { SiegeSchema } from './siege-state.ts';
import { ChestStateSchema } from './chest-state.ts';
import { HardcoreSchema } from './hardcore.ts';
import { MemberSaveSchema, MountSaveSchema, NpcSaveSchema } from './world-party.ts';
import {
  CoachTripSchema,
  CommissionSchema,
  CraftsmanStateSchema,
  HexSchema,
  MajorProjectStateSchema,
  PendingEncounterSchema,
  ProjectSchema,
  QuestStateSchema,
  RaisingSchema,
  TownLedgerSchema,
  WorkingStateSchema,
} from './world-state.ts';
import { DungeonChartSchema, DungeonStateSchema, LightSchema } from './world-dungeon.ts';

export const WORLD_SCHEMA_VERSION = 61;

/** A world save (docs/plan.md, Save/load): versioned, with the RNG state. */
export const WorldSaveSchema = z.strictObject({
  schemaVersion: z.literal(WORLD_SCHEMA_VERSION),
  region: IdSchema,
  /**
   * A custom overland map the world is played on (Sam's call), kept in the save so later edits in
   * the map editor don't change a world under way; null for the campaign's own regions.
   */
  map: RegionSchema.nullable(),
  /** The shipped realm the world is played on, or null for the campaign or a custom map. */
  realm: IdSchema.nullable(),
  /** The realm's ending: reached and waiting to be shown, or seen. */
  realmEnd: z.enum(['reached', 'seen']).nullable(),
  rng: z.tuple([z.int(), z.int(), z.int(), z.int()]),
  /** Days since the world began, and the quarter: morning, day, evening, night. */
  day: z.int().min(0),
  quarter: z.int().min(0).max(3),
  position: HexSchema,
  destination: HexSchema.nullable(),
  visited: z.array(z.string()),
  /** Explored hexes of the regions the party isn't in, by region (Phase 12). */
  elsewhere: z.record(IdSchema, z.array(z.string())),
  /** Hexes shown on the trade-route maps bought, by region. */
  routes: z.record(IdSchema, z.array(z.string())),
  rations: z.union([0, 4, 6, 8, 10, 12].map((n) => z.literal(n))),
  /** The water die, and whether today was spent partly in dry land (Sam's call: Water and fuel). */
  water: z.union([0, 4, 6, 8, 10, 12].map((n) => z.literal(n))),
  dryDay: z.boolean(),
  /** Quarters spent hiking today. */
  hikes: z.int().min(0),
  /** Tonight's shelter. */
  camp: z.enum(['none', 'made', 'failed']),
  /** A camp mishap ruined tonight's rest. */
  noRecovery: z.boolean(),
  lastTown: IdSchema,
  /** Empty only after the party fell, until a new one is recruited (Sam's call). */
  members: z.array(MemberSaveSchema).max(8),
  /** Hirelings and captives in the NPC slots. */
  npcs: z.array(NpcSaveSchema).max(2),
  /** Riding and war mounts, outside the NPC slots. */
  mounts: z.array(MountSaveSchema),
  /** PCs left at a tavern; any tavern can bring them back. */
  benched: z.array(MemberSaveSchema),
  /** PCs lost when the party fell, by character id: never to rejoin this world. */
  lost: z.array(z.strictObject({ id: z.string(), name: z.string() })),
  /** The party's pooled crowns. */
  purse: z.number().min(0),
  /** Loot dice carried unrolled, one entry per die size. */
  loot: z.array(LootDiceSchema),
  /** Each visited town's spending and loot since its thresholds last reset. */
  towns: z.record(IdSchema, TownLedgerSchema),
  /** What each settlement's shop has sold out of since its economy reset, by town. */
  shops: z.record(IdSchema, ShopStateSchema),
  /** The day the economic climate last moved the purse. */
  climateDay: z.int().min(0),
  encounter: PendingEncounterSchema.nullable(),
  /** A coach journey under way. */
  coach: CoachTripSchema.nullable(),
  /** The day of the party's last arena bout. */
  arenaDay: z.int().min(0).nullable(),
  /** Every quest taken, by id. */
  quests: z.record(IdSchema, QuestStateSchema),
  /** The party's place in a dungeon, or null on the surface. */
  dungeon: DungeonStateSchema.nullable(),
  /** The party's maps of dungeons it has left, by dungeon id. */
  charted: z.record(IdSchema, DungeonChartSchema),
  light: LightSchema,
  /** Dungeon captives freed, as "dungeon/level/x,y": each rescue happens once per world. */
  rescues: z.array(z.string()),
  /** Freed captives waiting at home to run an institution not yet founded there (captive `waits`). */
  waiting: z.array(z.strictObject({ captive: IdSchema, name: z.string(), town: IdSchema })),
  /** The raising quest on offer, and the day one was last taken (once a month). */
  raising: RaisingSchema,
  /** Crafting under way. */
  projects: z.array(ProjectSchema),
  /** Towns whose workshop the party owns. */
  workshops: z.array(IdSchema),
  /** Crafting components carried, by id; like loot dice they weigh nothing. */
  components: z.record(IdSchema, z.int().min(1)),
  /**
   * A pickup that left the party too heavy, waiting on it to choose what to leave behind: the loot
   * dice sizes and component ids it gained, and how far too heavy the party was before it
   * (docs/rules-adaptation.md, Party stash).
   */
  laden: z
    .strictObject({
      dice: z.array(z.int().min(1)),
      components: z.array(IdSchema),
      before: z.number().min(0),
    })
    .nullable(),
  /** Salvaged fractions of a component, by type, short of a whole scrap part. */
  scrap: z.partialRecord(ComponentTypeSchema, z.number().positive().lt(1)),
  /** Standing orders whose countersigns the party knows, and those it has ended (Phase 12b). */
  countersigns: z.array(IdSchema),
  ordersEnded: z.array(IdSchema),
  /** Garrison posts the party has beaten, by key (Phase 12c). */
  beaten: z.array(z.string()),
  /** Pieces of countersigns found, by "<order>:<dungeon>/<level>/<x>,<y>". */
  pieces: z.array(z.string()),
  /** The Wastes warlords fallen (docs/rules-adaptation.md, The Wastes: A warlord falls). */
  warlords: z.array(IdSchema),
  /** The party's Renown, not yet put into a project (Phase 22: Major projects). */
  renown: z.int().min(0),
  /** Major projects under way or finished, by id. */
  majorProjects: z.record(IdSchema, MajorProjectStateSchema),
  /** Workings under way or standing (Phase 22d). */
  workings: z.array(WorkingStateSchema),
  /** The warlord's clock, in segments (Phase 12d). */
  clock: z.int().min(0),
  /** Crafter's notes found, by set, and what became of them. */
  notes: z.record(IdSchema, z.enum(['found', 'burned', 'sold', 'kept', 'paid'])),
  /** The day a guide last found food and a physician last gave strain-free first aid. */
  hirelingDays: z.strictObject({ food: z.int().nullable(), aid: z.int().nullable() }),
  /** Dead hirelings whose shares the party has yet to pay or refuse. */
  deadShares: z.array(z.strictObject({ name: z.string().min(1), owed: z.number().min(0) })),
  /** Towns that won't hire for the party, and the day they relent. */
  hireBans: z.record(IdSchema, z.int().min(0)),
  /** Ruins generated so far: each one's layout seed, and the day its vault was emptied (Phase 12e). */
  ruins: z.record(
    IdSchema,
    z.strictObject({ seed: z.int().min(1), emptied: z.int().min(0).nullable() }),
  ),
  /** Loot caches taken, by dungeon, level, and cell. */
  caches: z.array(z.string()),
  /** Locked vaults and boss chests not yet opened (docs/rules-adaptation.md, Locks and chests). */
  chests: z.array(ChestStateSchema),
  /** Hidden sites: the seed that places them, and those found and used up, by "<region>:<hex>". */
  sites: z.strictObject({
    seed: z.int().min(1),
    found: z.array(z.string()),
    done: z.array(z.string()),
  }),
  /** Dungeons and ruins whose way down a tavern rumor has told the party of, by id. */
  rumors: z.array(IdSchema),
  /** What the party did with the Seal of Command, once decided. */
  ending: z.enum(['destroy', 'give', 'keep']).nullable(),
  /** Tokens of command authority the party carries. */
  authority: z.array(IdSchema),
  /** Sieges under way (Phase 23a). */
  sieges: z.array(SiegeSchema),
  /** Sacked settlements and the day their prices recover. */
  raided: z.record(IdSchema, z.int().min(0)),
  /** Each craftsman's month, by id, once the party has visited. */
  craftsmen: z.record(IdSchema, CraftsmanStateSchema),
  commissions: z.array(CommissionSchema),
  /** Each alchemist's month, by id, once the party has visited, and potions brewing to order. */
  alchemists: z.record(IdSchema, AlchemistStateSchema),
  brewOrders: z.array(BrewOrderSchema),
  /** Wizards' months and the scrolls and devices ordered from them (Sam's calls). */
  wizards: z.record(IdSchema, WizardStateSchema),
  wizardOrders: z.array(WizardOrderSchema),
  /**
   * Corpses left by the party's last won fight, as each one's hit dice, and where they lie: a hex
   * key above ground, or dungeon/level/cell below (Phase 14b).
   */
  corpses: z
    .strictObject({
      at: z.string(),
      hitDice: z.array(z.int().min(1)),
      /** The day the latest of them fell; Query the Skull reaches back a day per caster level. */
      day: z.int().min(0),
      /** Query the Skull has been cast on them (it may not be cast twice on the same corpse). */
      queried: z.boolean(),
    })
    .nullable(),
  /**
   * Members slain in the party's last fight, and where it was fought: a Healer can revive them
   * there before the party moves on or the day ends (Phase 14d).
   */
  fallen: z.strictObject({ at: z.string(), members: z.array(z.string()) }).nullable(),
  /**
   * Foes who surrendered in the party's last won fight, by monster id, and where: the party
   * questions them once, recruits one, and releases or kills the rest (Phase 19).
   */
  surrendered: z
    .strictObject({
      at: z.string(),
      monsters: z.array(IdSchema),
      questioned: z.boolean(),
      recruited: z.boolean(),
      /** Which of them made their save against Obnubilation of the Will, by place (Phase 21). */
      immune: z.array(z.boolean()).optional(),
    })
    .nullable(),
  /**
   * A captive freed with both NPC slots full, by id: they wait on the party to make room or to
   * send them on their own way (docs/rules-adaptation.md, NPCs in Phase 6c: Rescues).
   */
  freedCaptive: IdSchema.nullable(),
  /** The day a member last played the inn's common room for the party's lodging. */
  performedDay: z.int().min(0).nullable(),
  /** Monsters the party has named with Know, whose statistics it can see. */
  bestiary: z.array(IdSchema),
  /** Each faction's state, by id, once it has started (Phase 13). */
  factions: z.record(IdSchema, FactionStateSchema),
  /** Adopt the Simulacular Visage: the day it was cast, and who wears the seeming. */
  disguise: z.strictObject({ day: z.int().min(0), ids: z.array(z.string()) }).nullable(),
  /** The Jade Palanquin: the quarter, counted from the world's start, at which it fades. */
  palanquin: z.int().min(0).nullable(),
  /**
   * Pact of Stone and Sea: where (a dungeon level, or the surface) and on what day the pacts were
   * made, and each pacted member's element.
   */
  pacts: z
    .strictObject({
      at: z.string().min(1),
      day: z.int().min(0),
      by: z.record(z.string(), ElementSchema),
    })
    .nullable(),
  /** The hardcore options on (docs/rules-adaptation.md, Hardcore options). */
  hardcore: HardcoreSchema,
  log: z.array(z.string()),
});
export type WorldSave = z.infer<typeof WorldSaveSchema>;
export type PendingEncounter = z.infer<typeof PendingEncounterSchema>;

/** A full game save (docs/plan.md, Phase 11): the world and the character roster in one file. */
export const SAVE_BUNDLE_KIND = 'wastes-crawler-save';
export const SaveBundleSchema = z.strictObject({
  kind: z.literal(SAVE_BUNDLE_KIND),
  version: z.literal(1),
  /** A world save, checked by its own schema and migrations. */
  world: z.unknown(),
  /** A stored roster, checked by its own schema. */
  roster: z.unknown(),
});
export type SaveBundle = z.infer<typeof SaveBundleSchema>;
