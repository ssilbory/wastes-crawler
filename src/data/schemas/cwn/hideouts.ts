// Raider camps and the numbers raids go by (docs/rules-adaptation.md, Raider camps).
import { z } from 'zod';
import { DiceSchema, IdSchema } from '../common.ts';
import { CrawlLootSchema, CrawlProfileSchema, CrawlSiteSchema } from './crawl.ts';
import { WastesEncounterSchema } from './wastes-foes.ts';

/**
 * A vehicle raid's numbers: up to `aboard` defenders ride the camp's vehicle in round 1, with the
 * rest of a first wave of `waveSize` on foot; then waves of `waveSize` every `waveEvery` rounds.
 */
export const DriveSchema = z.strictObject({
  aboard: z.int().min(1),
  waveSize: z.int().min(1),
  waveEvery: z.int().min(1),
  /** The most defenders who come out in one raid; all of them if not given. */
  out: z.int().min(1).optional(),
  /** A heavy weapon, and how many of those on foot carry it, the first to come out first. */
  heavy: z.strictObject({ weapon: IdSchema, count: z.int().min(1) }).optional(),
});
export type Drive = z.infer<typeof DriveSchema>;

/** A raider camp: one level drawn once from the world's seed, never restocked. */
export const HideoutSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  col: z.int().min(0),
  row: z.int().min(0),
  /** Its level's size and what's on it besides the defenders and the vehicle. */
  layout: CrawlProfileSchema.omit({
    levels: true,
    keep: true,
    groups: true,
    boss: true,
    vehicle: true,
  }),
  /** Who holds it: each bunk's sleepers, every patrol, and every wave are this line. */
  foes: WastesEncounterSchema,
  /** How many hold it in all. */
  defenders: z.int().min(1),
  /** The SRD vehicle parked inside. */
  vehicle: IdSchema,
  /** How it meets a vehicle raid, if not by its depth's numbers (RaidRulesSchema). */
  drive: DriveSchema.optional(),
  /** Dollars a lead to it costs before the map's markup. */
  lead: z.int().min(1),
  /** What the crew takes when the camp falls. */
  loot: CrawlLootSchema,
  view: CrawlSiteSchema.shape.view,
});
export type Hideout = z.infer<typeof HideoutSchema>;

/** One alert level's patrols: a check every so many minutes of 1 in `odds`, and how many come. */
const PatrolSchema = z.strictObject({
  odds: z.int().min(1),
  count: z.union([z.int().min(1), DiceSchema]),
});

/** The numbers of a raid (Sam's calls, 2026-12-15 and 2026-12-18). */
export const RaidRulesSchema = z.strictObject({
  /** Eighths of the day spent by dusk: a raid begun then or later is by night. */
  nightStep: z.int().min(1),
  /** The alert a day raid starts at; a night raid starts at 0. */
  dayAlert: z.int().min(0).max(3),
  /** Patrols at alert 0, 1, and 2; at full alert every defender left comes at once. */
  patrols: z.tuple([PatrolSchema, PatrolSchema, PatrolSchema]),
  /** At full alert: waves of up to `size`, a wave every `every` rounds from the first. */
  waves: z.strictObject({ size: z.int().min(1), every: z.int().min(1) }),
  /** The round a defender drives the vehicle off at, at full alert. */
  runnerRound: z.int().min(1),
  /**
   * A vehicle raid's numbers by depth, from 0, in a plain game and with magic on, for a camp with
   * none of its own.
   */
  drive: z.strictObject({
    plain: z.array(DriveSchema).min(1),
    magic: z.array(DriveSchema).min(1),
  }),
  /** The Fix or Sneak check to take the vehicle. */
  vehicleCheck: z.int().min(6).max(14),
  /** Minutes the try takes: hotwiring a car is a minute (2.1.3). */
  vehicleMinutes: z.int().min(1),
  /** A stolen vehicle's hit points: this many tenths of its maximum, rounded up. */
  rideTenths: DiceSchema,
  /** Road hexes of fuel left in its tank, burning at its fault's rate. */
  rideHexes: DiceSchema,
  /** A garage pays this percent of list, times the share of hit points it has. */
  salePercent: z.int().min(1).max(100),
  /** Experience each operator there earns when the camp falls. */
  xp: z.int().min(0),
});
export type RaidRules = z.infer<typeof RaidRulesSchema>;

/** A stolen vehicle: its hit points, the fuel in its tank, and whether it still has its fault. */
export const RideSchema = z.strictObject({
  model: IdSchema,
  hp: z.int().min(1),
  fuel: z.number().min(0),
  /** One fault: it burns double fuel until a garage mends it. */
  fault: z.boolean(),
});
export type Ride = z.infer<typeof RideSchema>;
