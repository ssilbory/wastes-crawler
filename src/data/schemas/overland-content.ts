import { z } from 'zod';
import { ExposureSchema } from './ailment-content.ts';
import { DiceSchema, IdSchema } from './common.ts';
import { IntroSchema } from './setting-content.ts';
import { TownSizeSchema } from './town-content.ts';

/**
 * A terrain type (docs/rules-adaptation.md, Overland travel). `survive` is the SRD 2.12.5 forage
 * difficulty, also used to Lead the Way and Make Camp; `hunt` is the Hunt difficulty, or null where
 * there's no game. Water allows fishing.
 */
export const TerrainSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  /** One character in the map's terrain rows. */
  glyph: z.string().length(1),
  movement: z.enum(['open', 'difficult', 'impassable']),
  survive: z.int().min(2),
  hunt: z.int().min(2).nullable(),
  water: z.boolean(),
  /** Nights here are harsh, so sleeping without a camp makes a character Cold. */
  harsh: z.boolean(),
  /** Dry land: a day spent here rolls the water die (Sam's call: Water and fuel). */
  dry: z.literal(true).optional(),
  /** No wood to gather here for a fire (Sam's call: Water and fuel). */
  treeless: z.literal(true).optional(),
  encounters: IdSchema,
  /** A disease the party may catch spending the night here (Sam's call). */
  exposure: ExposureSchema.optional(),
});
export type Terrain = z.infer<typeof TerrainSchema>;

export const DangerSchema = z.enum(['road', 'ordinary', 'dangerous']);
export type Danger = z.infer<typeof DangerSchema>;

/** Overlay glyphs: `=` a road, `.` ordinary land, `!` dangerous wilderness. */
export const DANGER_GLYPHS: Record<string, Danger> = {
  '=': 'road',
  '.': 'ordinary',
  '!': 'dangerous',
};

export const SiteSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  kind: z.literal('town'),
  panorama: z
    .enum([
      'gatehouse',
      'caravan',
      'cairns',
      'forge',
      'workshops',
      'lanterns',
      'ferry',
      'salt-pans',
      'bakery',
      'well-house',
      'cistern',
      'carts',
      'salt-road',
      'glass-pool',
      'grove',
      'sand-ship',
      'ruined-gate',
      'ash-well',
      'signal-tower',
      'sunscar',
      'vale',
    ])
    .optional(),
  /** Sets the town's spending and loot thresholds. */
  size: TownSizeSchema,
  col: z.int().min(0),
  row: z.int().min(0),
});
export type Site = z.infer<typeof SiteSchema>;

/** A hex where a road leaves one region for another (Phase 12, Sam's call: the Borderlands lead on). */
export const RegionExitSchema = z.strictObject({
  name: z.string().min(1),
  col: z.int().min(0),
  row: z.int().min(0),
  to: z.strictObject({ region: IdSchema, col: z.int().min(0), row: z.int().min(0) }),
});
export type RegionExit = z.infer<typeof RegionExitSchema>;

/** What hangs over a region's known land on the map, and at which quarters (0 morning to 3 night). */
export const RegionWeatherSchema = z.strictObject({
  kind: z.enum(['mist']),
  quarters: z.array(z.int().min(0).max(3)).min(1),
});
export type RegionWeather = z.infer<typeof RegionWeatherSchema>;

/** An overland region as glyph rows in odd-q offset layout (src/rules/hex.ts). */
export const RegionSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  terrain: z.array(z.string().min(1)).min(1),
  overlay: z.array(z.string().min(1)).min(1),
  sites: z.array(SiteSchema).min(1),
  /** The town a new party starts in. */
  start: IdSchema,
  exits: z.array(RegionExitSchema),
  /** Bound garrisons at fixed posts, met on entering the hex (Phase 12b). */
  garrisons: z.array(
    z.strictObject({
      order: IdSchema,
      col: z.int().min(0),
      row: z.int().min(0),
      enemies: z.array(z.array(IdSchema).min(1).max(8)).min(1).max(3),
    }),
  ),
  /** Encounter tables by terrain id, in place of each terrain's own. */
  encounters: z.record(IdSchema, IdSchema),
  /** Weather drawn on the map; presentation only. */
  weather: RegionWeatherSchema.optional(),
});
export type Region = z.infer<typeof RegionSchema>;

/**
 * A realm (docs/rules-adaptation.md, Realms; Sam's call): shipped regions joined by roads, played
 * as a world of their own without the campaign's story. A new party starts in `start`'s town.
 */
export const RealmSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  /** The start screen's one-line pitch. */
  text: z.string().min(1),
  regions: z.array(IdSchema).min(1),
  /** The region a new party sets out in. */
  start: IdSchema,
  /** The only gear its shops sell besides the staples, all of it in every settlement (Sam's call). */
  shop: z.array(IdSchema).min(1).optional(),
  /**
   * The faction its villages answer to, the party's ally there (Sam's call: the Wastes' factions);
   * a realm without one has no faction turn or sieges.
   */
  ally: IdSchema.optional(),
  /** A settlement held against the ally is shut to the party: no shop, inn, or other service. */
  heldShut: z.boolean().optional(),
  /**
   * The party can build here: major projects and institutions, and Renown to spend on them (Sam's
   * calls: the Wastes and the Sealed Vale). Its ally, if any, is asked for help; with none, no one is.
   */
  projects: z.boolean().optional(),
  /** What the party is told as a new world in the realm starts (Sam's call), as the campaign's. */
  intro: IntroSchema.optional(),
  /**
   * Where the realm's journey ends (Sam's call): reaching this hex with no fight pending shows the
   * ending once, and the party can go back to the title screen or keep adventuring.
   */
  ending: z
    .strictObject({
      region: IdSchema,
      col: z.int().min(0),
      row: z.int().min(0),
      title: z.string().min(1),
      paragraphs: z.array(z.string().min(1)).min(1),
    })
    .optional(),
});
export type Realm = z.infer<typeof RealmSchema>;

export const EncounterGroupSchema = z.strictObject({
  monster: IdSchema,
  /** A fixed number, or dice. */
  count: z.union([z.int().min(1), DiceSchema]),
  /** The enemy row they stand in, front first. */
  row: z.int().min(0).max(2),
});

/**
 * Wandering encounters by terrain. Hostile groups fight unless the reaction roll is friendly or
 * better; wary ones only on an unfriendly roll or worse (SRD 5.2.1).
 */
export const EncounterTableSchema = z.strictObject({
  id: IdSchema,
  entries: z
    .array(
      z.strictObject({
        weight: z.int().min(1),
        nature: z.enum(['hostile', 'wary']),
        groups: z.array(EncounterGroupSchema).min(1),
        /** A captive the group holds, freed by winning or by parley. */
        captive: IdSchema.optional(),
        /** A bound patrol's standing order (Phase 12b). */
        order: IdSchema.optional(),
        /** Paladin 'rescuers', who fight a party with elves or gnomes in it (Phase 12b). */
        rescuers: z.literal(true).optional(),
        /** Rolled only once the warlord's clock has reached this many segments (Phase 12d). */
        minClock: z.int().min(1).optional(),
        /** The Wastes warlord whose warband this is: struck from the table once they fall. */
        warband: IdSchema.optional(),
      }),
    )
    .min(1),
});
export type EncounterTable = z.infer<typeof EncounterTableSchema>;

const Who = z.enum(['one', 'all']);

export const MishapEffectSchema = z.discriminatedUnion('kind', [
  /** The march stops in the hex just entered. */
  z.strictObject({ kind: z.literal('end-march') }),
  z.strictObject({ kind: z.literal('damage'), dice: DiceSchema, who: Who }),
  z.strictObject({ kind: z.literal('strain'), amount: z.int().min(1), who: Who }),
  z.strictObject({ kind: z.literal('rations'), steps: z.int().max(-1) }),
  /** Like a night without shelter: no recovery tonight (SRD 2.12.4). */
  z.strictObject({ kind: z.literal('no-recovery') }),
  /** An extra wandering encounter check. */
  z.strictObject({ kind: z.literal('encounter') }),
]);
export type MishapEffect = z.infer<typeof MishapEffectSchema>;

/** Travel and camp mishaps (docs/rules-adaptation.md, Lead the Way and Make Camp); our text. */
export const MishapSchema = z.strictObject({
  id: IdSchema,
  table: z.enum(['travel', 'camp']),
  weight: z.int().min(1),
  text: z.string().min(1),
  effect: MishapEffectSchema,
});
export type Mishap = z.infer<typeof MishapSchema>;

export const SeasonSchema = z.enum(['spring', 'summer', 'autumn', 'winter']);

export const OverlandRulesSchema = z.strictObject({
  /** Wandering encounter die per quarter day, by danger (1 in N). */
  encounterDice: z.strictObject({
    road: z.int().min(2),
    ordinary: z.int().min(2),
    dangerous: z.int().min(2),
  }),
  /** Rations die steps for a successful Forage and Hunt. */
  forageSteps: z.int().min(1),
  huntSteps: z.int().min(1),
  /** A slain beast steps the rations die up once per this many hit dice, rounded up (Phase 17). */
  butcherHitDicePerStep: z.int().min(1),
  months: z.array(z.strictObject({ name: z.string().min(1), season: SeasonSchema })).length(12),
  daysPerMonth: z.int().min(1),
  /** The calendar date a new world starts on, 0-based month. */
  start: z.strictObject({ month: z.int().min(0).max(11), day: z.int().min(1) }),
});
export type OverlandRules = z.infer<typeof OverlandRulesSchema>;
