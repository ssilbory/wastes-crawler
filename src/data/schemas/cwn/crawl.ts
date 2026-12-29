import { z } from 'zod';
import { MonsterFigureSchema } from '../figure-content.ts';
import { DiceSchema, IdSchema } from '../common.ts';
import { WastesRoadLineSchema } from './wastes-foes.ts';

const CellSchema = z.strictObject({ x: z.int().min(0), y: z.int().min(0) });
const FacingSchema = z.enum(['n', 'e', 's', 'w']);

/** Foes in a crawl site: a group sized to the crew, as on the road (Mixed groups). */
export const CrawlLineSchema = WastesRoadLineSchema.omit({
  captive: true,
  ride: true,
  magic: true,
}).extend({ weight: z.int().min(1) });
export type CrawlLine = z.infer<typeof CrawlLineSchema>;

/** What a cache or safe holds: dice of each currency, and goods each on a 1 in N chance. */
export const CrawlLootSchema = z.strictObject({
  bullets: DiceSchema.nullable(),
  scrap: DiceSchema.nullable(),
  components: DiceSchema.nullable(),
  fuel: DiceSchema.nullable(),
  items: z.array(
    z.strictObject({
      kind: z.enum(['weapon', 'armor', 'gear']),
      id: IdSchema,
      odds: z.int().min(1),
    }),
  ),
  /** Cyber salvaged from the dead, carried as used implants (3.6.2). */
  implants: z.array(z.strictObject({ id: IdSchema, odds: z.int().min(1) })),
});
export type CrawlLoot = z.infer<typeof CrawlLootSchema>;

/** Something on a square of a crawl level (Sam's calls, docs/rules-adaptation.md, Crawl sites). */
export const CrawlFeatureSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('cache'), at: CellSchema, loot: CrawlLootSchema }),
  z.strictObject({
    kind: z.literal('safe'),
    at: CellSchema,
    difficulty: z.int().min(6).max(14),
    loot: CrawlLootSchema,
  }),
  z.strictObject({ kind: z.literal('trap'), at: CellSchema, trap: IdSchema }),
  z.strictObject({ kind: z.literal('sentry'), at: CellSchema, sentry: IdSchema }),
  z.strictObject({ kind: z.literal('camera'), at: CellSchema }),
  z.strictObject({ kind: z.literal('foes'), at: CellSchema, foes: CrawlLineSchema }),
  /** A rung of the boss ladder: its boss and guards (data/content/chrome/ladder.json). */
  z.strictObject({ kind: z.literal('boss'), at: CellSchema, rung: IdSchema }),
  /** A terminal for hacking, which comes later. */
  z.strictObject({ kind: z.literal('terminal'), at: CellSchema }),
  /** A raider camp's parked vehicle (hideouts.ts), on no network. */
  z.strictObject({ kind: z.literal('vehicle'), at: CellSchema }),
]);
export type CrawlFeature = z.infer<typeof CrawlFeatureSchema>;

/** A locked door: the `l` edge on a cell's side, and the check to open it. */
export const CrawlLockSchema = z.strictObject({
  at: CellSchema,
  side: FacingSchema,
  difficulty: z.int().min(6).max(14),
});

/** One level of a crawl site, in the doubled ASCII format (docs/content-guide.md). */
export const CrawlLevelSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  rows: z.array(z.string().min(3)).min(3),
  features: z.array(CrawlFeatureSchema),
  locks: z.array(CrawlLockSchema),
});
export type CrawlLevel = z.infer<typeof CrawlLevelSchema>;

/** A trap or hazard: the Notice to spot it, the Fix to disarm it, and what it does (2.3.0). */
export const CrawlTrapSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  notice: z.int().min(6).max(14),
  disarm: z.int().min(6).max(14),
  damage: DiceSchema,
});
export type CrawlTrap = z.infer<typeof CrawlTrapSchema>;

/** A sentry gun: a fixed mount with its own numbers, built around an SRD weapon. */
export const CrawlSentrySchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  hp: z.int().min(1),
  ac: z.int().min(1),
  traumaTarget: z.int().min(1),
  weapon: IdSchema,
  hit: z.int(),
});
export type CrawlSentry = z.infer<typeof CrawlSentrySchema>;

/** How a generated site is laid out and filled (Sam's call: seeded, restocked). */
export const CrawlProfileSchema = z.strictObject({
  levels: z.int().min(1).max(4),
  width: z.int().min(4).max(16),
  height: z.int().min(4).max(16),
  foes: z.int().min(0),
  /** How many of them stay, when not all: the rest are drawn and dropped, moving nothing else. */
  keep: z.int().min(1).optional(),
  caches: z.int().min(0),
  safes: z.int().min(0),
  traps: z.int().min(0),
  cameras: z.int().min(0),
  sentries: z.int().min(0),
  locks: z.int().min(0),
  /** The difficulties locks and safes are drawn from. */
  lockDifficulty: z.array(z.int().min(6).max(14)).min(1),
  /** The groups placed on each level, picked by weight. */
  groups: z.array(CrawlLineSchema).min(1),
  trapKinds: z.array(IdSchema).min(1),
  sentryKinds: z.array(IdSchema).min(1),
  loot: CrawlLootSchema,
  safeLoot: CrawlLootSchema,
  /** The ladder rung whose boss holds the last level, in every stocking until beaten. */
  boss: IdSchema.optional(),
  /** A raider camp's vehicle, parked on the last level's farthest square. */
  vehicle: z.boolean().optional(),
});
export type CrawlProfile = z.infer<typeof CrawlProfileSchema>;

/** A crawl site: authored levels, or a profile to generate them from. */
export const CrawlSiteSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  kind: z.enum(['ruin', 'dump', 'stronghold', 'underground']),
  levels: z.array(CrawlLevelSchema),
  profile: CrawlProfileSchema.nullable(),
  /** Who wanders the site, picked by weight. */
  wanderers: z.array(CrawlLineSchema).min(1),
  /** How the first-person view draws it; entry is the note for a display inside the way in. */
  view: z
    .strictObject({
      style: z.enum(['transit', 'shop', 'relay']),
      entry: z.string().min(1).optional(),
    })
    .optional(),
});
export type CrawlSite = z.infer<typeof CrawlSiteSchema>;
export type CrawlViewStyle = NonNullable<CrawlSite['view']>['style'];

/** The Chrome Wastes' crawl content (data/content/chrome/crawl.json). */
export const CrawlContentSchema = z.strictObject({
  figures: z.strictObject({
    npc: z.record(IdSchema, MonsterFigureSchema),
    creature: z.record(IdSchema, MonsterFigureSchema),
    machine: z.record(IdSchema, MonsterFigureSchema),
  }),
  rules: z.strictObject({
    /** 2.1.3: mission time ticks a minute a step. */
    minutesPerStep: z.int().min(1),
    /** A wandering-foe check every so many minutes, 1 in N, or 1 in M once alerted. */
    checkEveryMinutes: z.int().min(1),
    wanderOdds: z.int().min(1),
    alertOdds: z.int().min(1),
    /** Minutes a try at a lock or safe takes. */
    lockMinutes: z.int().min(1),
    /** Generated sites get a new layout, foes, and loot this often. */
    restockDays: z.int().min(1),
    /** Minutes inside that make an eighth of the travel day. */
    minutesPerEighth: z.int().min(1),
    /** How far down a corridor cameras and sentries see. */
    sight: z.int().min(1),
  }),
  traps: z.array(CrawlTrapSchema).min(1),
  sentries: z.array(CrawlSentrySchema).min(1),
  sites: z.array(CrawlSiteSchema).min(1),
});
export type CrawlContent = z.infer<typeof CrawlContentSchema>;
