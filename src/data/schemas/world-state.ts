// Encounters, quests, projects, and journeys under way in a world save.
import { z } from 'zod';
import { IdSchema } from './common.ts';
import { SiegeFightSchema } from './siege-state.ts';

export const HexSchema = z.strictObject({ col: z.int().min(0), row: z.int().min(0) });

export const ReactionSchema = z.enum([
  'aggressive',
  'unfriendly',
  'expected',
  'friendly',
  'helpful',
]);

export const PendingEncounterSchema = z.strictObject({
  enemies: z.array(z.array(IdSchema)).min(1).max(3),
  nature: z.enum(['hostile', 'wary']),
  /** The group's mood, moved by parley (SRD 5.2.1). */
  reaction: ReactionSchema,
  /** The party has tried its one parley. */
  parleyed: z.boolean(),
  /** A captive they hold, or null. */
  captive: IdSchema.nullable(),
  /** The quest whose fixed encounter this is, or null for a wandering one. */
  quest: IdSchema.nullable(),
  /** A hireling type one of them offers to sign on as, after a helpful parley. */
  offer: IdSchema.nullable(),
  /** A beast that offers to follow a handler with Animal Ken, after a helpful parley. */
  beast: IdSchema.optional(),
  /** True when the group means to fight. */
  hostile: z.boolean(),
  /** The party spotted them first and can slip away. */
  spotted: z.boolean(),
  text: z.string(),
  /** A bound garrison's or patrol's standing order (Phase 12b). */
  order: IdSchema.optional(),
  /** The garrison post (Phase 12c) or grove this group holds, by key, so a won fight clears it. */
  garrison: z.string().optional(),
  /** The faction asset this patrol belongs to, as faction:uid (Phase 13b). */
  patrol: z.string().optional(),
  /** The part of a siege this fight is (Phase 23a). */
  siege: SiegeFightSchema.optional(),
  /**
   * Undead left dazed by Command the Dead, counted by monster id: that many of each lose their
   * first turn in the fight (vendor/wwn-srd/4.0 Magic and Spellcasting/4.6.0 Necromancer Spells.md).
   */
  dazed: z.record(z.string(), z.int().min(1)).optional(),
});

/** Crowns spent and loot cashed in at one town, at listed value, since `since` (a day). */
export const TownLedgerSchema = z.strictObject({
  spent: z.number().min(0),
  looted: z.number().min(0),
  since: z.int().min(0),
});
export type TownLedger = z.infer<typeof TownLedgerSchema>;

/** A quest taken (docs/rules-adaptation.md, Quests in Phase 6): the step in progress. */
export const QuestStateSchema = z.strictObject({
  status: z.enum(['active', 'ready', 'done', 'failed']),
  step: z.int().min(0),
  acceptedDay: z.int().min(0),
});
export type QuestState = z.infer<typeof QuestStateSchema>;

/** A major project the party has put Renown into (docs/rules-adaptation.md, Major projects). */
export const MajorProjectStateSchema = z.strictObject({
  /** Renown put in, bought points included. */
  renown: z.int().min(0),
  /** Points bought with crowns, which set the next point's price. */
  bought: z.int().min(0),
  /** The day it was finished, or null while under way. */
  done: z.int().min(0).nullable(),
  /** Building work days left once its crowns are paid, or null before (Phase 22b). */
  daysLeft: z.int().min(0).nullable(),
  /** Factions asked for help, and what each took off once it gave it (0 while asked). */
  help: z.array(z.strictObject({ faction: IdSchema, points: z.int().min(0) })),
  /** The faction set to strike the place after it was pushed through (lingering trouble). */
  trouble: IdSchema.nullable(),
  /** The day its effect comes back after a strike shut it, or null. */
  shutUntil: z.int().min(0).nullable(),
  /** An institution's specialist, by name, once settled there (Phase 22c); null for any other. */
  specialist: z.string().min(1).nullable(),
});
export type MajorProjectState = z.infer<typeof MajorProjectStateSchema>;

/** A Working under way or standing (docs/rules-adaptation.md, Major projects: Workings). */
export const WorkingStateSchema = z.strictObject({
  working: IdSchema,
  /** The settlement it stands in. */
  town: IdSchema,
  /** The member who leads its building. */
  lead: z.string().min(1),
  /** Days of building left; at 0 the lead makes the final check each day until it holds. */
  daysLeft: z.int().min(0),
  /** Days in a row the lead has been off the Working's map. */
  away: z.int().min(0),
  /** The day it was finished, or null while under way. */
  done: z.int().min(0).nullable(),
});
export type WorkingState = z.infer<typeof WorkingStateSchema>;

/** An item being crafted (docs/rules-adaptation.md, Crafting and modifying gear). */
export const ProjectSchema = z.strictObject({
  /** The member doing the work; each works on one thing at a time. */
  crafter: z.string().min(1),
  /** Gear, a mod or stripping one (Phase 10b), a brew, a scroll, a device, or forged magic. */
  kind: z.enum(['gear', 'mod', 'strip', 'brew', 'scribe', 'device', 'forge']),
  /** The item built, or the item a mod goes on or comes off. */
  item: IdSchema,
  mod: IdSchema.optional(),
  /** The serial of the inventory line a mod goes on or comes off. */
  target: z.string().min(1).optional(),
  /** The components a mod being installed has used up. */
  components: z.array(IdSchema).optional(),
  quality: z.enum(['jury-rigged', 'normal', 'mastercrafted']),
  small: z.literal(true).optional(),
  /** A brew's batch size (docs/rules-adaptation.md, Potions: Brewing). */
  doses: z.int().min(1).optional(),
  /** The spell a scroll being written holds, or the spells a wand or staff will. */
  spell: IdSchema.optional(),
  spells: z.array(IdSchema).min(1).optional(),
  /**
   * A forging's bonus, ability, and the flaws taken going on after failures; its first attempt's
   * days; and whether it has just failed, waiting to be started over or gone on with a flaw.
   */
  bonus: z.int().min(1).max(3).optional(),
  ability: IdSchema.optional(),
  flaws: z.array(IdSchema).min(1).optional(),
  days: z.int().min(1).optional(),
  failed: z.literal(true).optional(),
  /** Days of work left; a camp shift is half a day (Sam's call). */
  daysLeft: z.number().positive().multipleOf(0.5),
  /** The town where the parts were bought. */
  town: IdSchema,
  /** The crafter stayed behind at that town's workshop to finish it. */
  staying: z.boolean(),
});
export type Project = z.infer<typeof ProjectSchema>;

/** A craftsman's month: trade pool left, magic weapons and armor, and components for sale. */
export const CraftsmanStateSchema = z.strictObject({
  since: z.int().min(0),
  pool: z.number().min(0),
  /** `weapon` names the weapon or suit of armor (the field predates magic armor). */
  stock: z.array(z.strictObject({ weapon: IdSchema, bonus: z.int().min(1).max(3) })),
  /** Ready-made plain work: normal, mastercrafted, or normal with a mod (Sam's call). */
  goods: z.array(
    z.strictObject({
      item: IdSchema,
      quality: z.literal('mastercrafted').optional(),
      mod: IdSchema.optional(),
    }),
  ),
  parts: z.record(IdSchema, z.int().min(1)),
});
export type CraftsmanState = z.infer<typeof CraftsmanStateSchema>;

/**
 * A weapon or suit of armor commissioned from a craftsman, collected in their town once ready:
 * normal or mastercrafted, with a mod, a magic bonus, and an ability as asked (Sam's calls).
 */
export const CommissionSchema = z.strictObject({
  craftsman: IdSchema,
  /** The weapon or suit of armor (the field predates magic armor). */
  weapon: IdSchema,
  bonus: z.int().min(1).max(3).optional(),
  quality: z.literal('mastercrafted').optional(),
  mod: IdSchema.optional(),
  /** A special ability asked for besides (SRD 4.9.3). */
  ability: IdSchema.optional(),
  readyDay: z.int().min(0),
});
export type Commission = z.infer<typeof CommissionSchema>;

/** Raising quests (docs/rules-adaptation.md, Raising quests). */
export const RaisingSchema = z.strictObject({
  offer: IdSchema.nullable(),
  accepted: z.int().min(0).nullable(),
});
export type Raising = z.infer<typeof RaisingSchema>;

/** A coach journey under way: the road hexes still ahead, and the last day checked for ambush. */
export const CoachTripSchema = z.strictObject({
  route: IdSchema,
  to: IdSchema,
  path: z.array(HexSchema),
  checkedDay: z.int().min(0).nullable(),
});
export type CoachTrip = z.infer<typeof CoachTripSchema>;
