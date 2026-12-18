// The Chrome Wastes world's authored content: maps, sites, encounters, and machines.
import { z } from 'zod';
import { DiceSchema, IdSchema } from '../common.ts';
import { VehicleSizeSchema } from './vehicles.ts';
import { CreatureSchema } from './creatures.ts';
import { CampContentSchema } from './wastes-camp.ts';
import { CaptiveSchema, GuardTypeSchema } from './passengers.ts';

/** A danger the threat readout names: the first whose odds a way of fighting meets. */
export const ThreatDangerSchema = z.strictObject({
  word: z.string().min(1),
  /** The crew wins at least this share of trial fights. */
  minWinRate: z.number().min(0).max(1),
  /** And someone goes down in less than this share. */
  downBelow: z.number().min(0).max(1).optional(),
});
export type ThreatDanger = z.infer<typeof ThreatDangerSchema>;

/** A Chrome Wastes terrain: a map glyph, drawn with a shared terrain's art, under its own name. */
export const WastesTerrainSchema = z.strictObject({
  glyph: z.string().length(1),
  /** The overland terrain whose art draws it (data/content/terrains.json). */
  art: IdSchema,
  name: z.string().min(1),
  passable: z.boolean(),
});

/** A street doc's clinic (vendor/cwn-srd/ 3.6.1): their skill total and their tools and rooms. */
export const WastesDocSchema = z.strictObject({
  name: z.string().min(1),
  /** The doc's Heal skill total: +2 average, +3 better, +4 elite (3.6.1). */
  skill: z.int().min(1),
  /** The table's modifiers for their surgical theater and room (3.6.1), together. */
  tools: z.int().min(-2).max(4),
  /** How many cyber systems they have on the shelf each week. */
  cyberStock: z.int().min(0),
  /** The clinic's workshop, rented by the day to build cyber mods (2.8.2). */
  rentPerDay: z.int().min(0),
});
export type WastesDoc = z.infer<typeof WastesDocSchema>;

/** A trade post's weekly stock: so many of each kind, and how rare restricted (@) goods are. */
export const WastesTradeSchema = z.strictObject({
  weapons: z.int().min(0),
  armor: z.int().min(0),
  gear: z.int().min(0),
  /** Cyberdecks on the shelf (3.7.0), none dearer than the post can get (Sam's call). */
  decks: z.int().min(0).default(0),
  deckMaxCost: z.int().min(0).default(0),
  /** Each restricted item is on the shelf with a 1 in N chance; 0 for never. */
  restrictedOdds: z.int().min(0),
});

/** What a site offers the crew (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: 6c). */
export const WastesServicesSchema = z.strictObject({
  fuel: z.boolean(),
  /** Only city trading posts take and give credits. */
  credits: z.boolean(),
  /** A garage to rent for building vehicle mods (2.8.2: $500 a day). */
  workshop: z.strictObject({ rentPerDay: z.int().min(0) }).nullable(),
  trade: WastesTradeSchema.nullable(),
  doc: WastesDocSchema.nullable(),
  /** A codesmith who sells program Verbs and Subjects (4.3.1). */
  codesmith: z.boolean().default(false),
});
export type WastesServices = z.infer<typeof WastesServicesSchema>;

/** A place on a map: a city gate or a settlement, with what it offers. Crawl sites come in 6d. */
export const WastesSiteSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  kind: z.enum(['gate', 'settlement', 'crawl']),
  col: z.int().min(0),
  row: z.int().min(0),
  services: WastesServicesSchema,
  /** A crawl site's id in data/content/chrome/crawl.json. */
  crawl: IdSchema.optional(),
  /** Hidden until this rung of the boss ladder falls and its intel shows the way. */
  hiddenUntil: IdSchema.optional(),
});
export type WastesSite = z.infer<typeof WastesSiteSchema>;

export const WastesExitSchema = z.strictObject({
  name: z.string().min(1),
  col: z.int().min(0),
  row: z.int().min(0),
  to: z.strictObject({ map: IdSchema, col: z.int().min(0), row: z.int().min(0) }),
});

/**
 * Foes on the road: each vehicle (an SRD model with fittings and mounted guns) carries this many
 * of the line's foes, the first at the wheel. Only these lines bring road fights and chases.
 */
export const WastesRideSchema = z.strictObject({
  model: IdSchema,
  fittings: z.array(IdSchema),
  weapons: z.array(IdSchema),
  crew: z.int().min(1),
});
export type WastesRide = z.infer<typeof WastesRideSchema>;

/** One line of an encounter table: an SRD foe or a rogue machine, how many, and their loot. */
export const WastesEncounterSchema = z.strictObject({
  kind: z.enum(['npc', 'machine', 'creature']),
  id: IdSchema,
  /** A fixed number, or dice: of foes, or of vehicles for a line with a ride. */
  count: z.union([z.int().min(1), DiceSchema]),
  ride: WastesRideSchema.optional(),
  weight: z.int().min(1),
  /** Met only in games with magic on (mage foes in the wastes, Sam's call). */
  magic: z.boolean().optional(),
  /** Bullets and scrap each beaten foe leaves. */
  bullets: DiceSchema.nullable(),
  scrap: DiceSchema.nullable(),
  /** Fuel units in their tanks and cans. */
  fuel: DiceSchema.nullable(),
});
export type WastesEncounter = z.infer<typeof WastesEncounterSchema>;

/** A map's table line, which can hold a captive. */
export const WastesRoadLineSchema = WastesEncounterSchema.extend({ captive: IdSchema.optional() });
export type WastesRoadLine = z.infer<typeof WastesRoadLineSchema>;

export const WastesMapSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  /** Rows of terrain glyphs, all the same width. */
  terrain: z.array(z.string().min(1)).min(1),
  /** Rows of `=` highway, `.` ordinary, `!` dangerous, matching the terrain rows. */
  overlay: z.array(z.string().min(1)).min(1),
  sites: z.array(WastesSiteSchema),
  exits: z.array(WastesExitSchema),
  /** Percent added to SRD prices out here (Sam's call: the farther from the city, the dearer). */
  markup: z.int().min(0),
  /** Maps past the first on its road out, added to camp job difficulties (Sam's call, Camp). */
  depth: z.int().min(0),
  /** 1 in N chance of an encounter on entering a hex, by its danger. */
  encounterOdds: z.strictObject({
    road: z.int().min(1),
    ordinary: z.int().min(1),
    dangerous: z.int().min(1),
  }),
  encounters: z.array(WastesRoadLineSchema).min(1),
});
export type WastesMap = z.infer<typeof WastesMapSchema>;

/** A rogue machine: a drone gone feral (Sam's call), with the guns it carries. */
export const MachineSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  portrait: IdSchema.optional(),
  drone: IdSchema,
  fittings: z.array(IdSchema),
  weapons: z.array(IdSchema),
  /** A melee attack of its own, such as a bite: lethal, with no Shock or Trauma Die. */
  melee: z.strictObject({ name: z.string().min(1), damage: DiceSchema }).optional(),
  /** Its Morale score (5.2.0), checked on 2d6; absent, it never breaks. */
  morale: z.int().min(2).max(12).optional(),
});
export type Machine = z.infer<typeof MachineSchema>;

const PercentSchema = z.int().min(0).max(100);

/** The Chrome Wastes world's authored content (data/content/chrome/wastes.json). */
export const WastesContentSchema = z.strictObject({
  terrains: z.array(WastesTerrainSchema).min(1),
  maps: z.array(WastesMapSchema).min(1),
  machines: z.array(MachineSchema),
  /** The magical world's creatures (8f2; data/content/chrome/creatures.json). */
  creatures: z.array(CreatureSchema).default([]),
  /** Both worlds' captives, held by lines of the maps' tables. */
  captives: z.array(CaptiveSchema).default([]),
  /** The guards settlements sell, and the names they go by. */
  guards: z.array(GuardTypeSchema),
  guardNames: z.array(z.string().min(1)).min(1),
  /** Where a game in the magical world starts (8f2; data/content/chrome/magic-world.json). */
  magicStart: z
    .strictObject({ map: IdSchema, col: z.int().min(0), row: z.int().min(0) })
    .optional(),
  /** The magical world's maps, by id; every other map is the wastes'. */
  magicMaps: z.array(IdSchema),
  start: z.strictObject({ map: IdSchema, col: z.int().min(0), row: z.int().min(0) }),
  travel: z.strictObject({
    /** Eighths of a day a hex takes: on a highway, and off it. */
    roadSteps: z.int().min(1),
    offroadSteps: z.int().min(1),
    stepsPerDay: z.int().min(1),
    /** On foot, without the rig. */
    footSteps: z.int().min(1),
  }),
  fuel: z.strictObject({
    /** Dollars a fuel unit costs. */
    unitPrice: z.int().min(1),
    /** Units a full tank holds, by vehicle size: a day of driving. */
    tankUnits: z.record(VehicleSizeSchema, z.int().min(1)),
    /** Spare fuel the rig's bed holds in jerrycans (Sam's call: 3 spare tanks). */
    spareUnits: z.int().min(0),
    /** Percent of its tank a beaten foe vehicle leaves to siphon, rounded down (Sam's call). */
    rideSiphonPercent: z.int().min(0).max(100),
    /** Every trade post barters fuel for scrap (Sam's call): units a day, at times the fuel price. */
    barter: z.strictObject({ unitsPerDay: z.number().positive(), priceTimes: z.int().min(1) }),
  }),
  /** 1 in N chance of a special component from each foe vehicle wrecked (Sam's call). */
  salvage: z.strictObject({ componentOdds: z.int().min(1) }),
  /** Roadside wrecks (Sam's call): 1 in N open hexes by danger, their fuel, 1 in N encounter. */
  wrecks: z.strictObject({
    odds: z.strictObject({
      road: z.int().min(1),
      ordinary: z.int().min(1),
      dangerous: z.int().min(1),
    }),
    fuel: DiceSchema,
    encounterOdds: z.int().min(1),
  }),
  /** Trading (Sam's calls): stock changes every so many days; goods sell for a share of list. */
  market: z.strictObject({ restockDays: z.int().min(1), sellPercent: z.int().min(1).max(100) }),
  /**
   * Living in the rig (3.2.1, 3.9.2): Living Quarters are slum living, middle class for an Ace
   * Driver or Roamer, at the slum price; unpaid, squatting. Dollars a month per person, and the
   * max System Strain change of each.
   */
  living: z.strictObject({
    monthDays: z.int().min(1),
    price: z.int().min(0),
    strain: z.strictObject({ squatter: z.int(), slum: z.int(), middle: z.int() }),
  }),
  /** 3.6.4: days between cyber maintenance; Wired's first stretch (1.5.2: two months). */
  cyberCare: z.strictObject({ intervalDays: z.int().min(1), wiredFirstDays: z.int().min(1) }),
  /** Dollars a bullet and a unit of scrap are worth. */
  currency: z.strictObject({ bullet: z.int().min(1), scrap: z.int().min(1) }),
  roadMapPrice: z.int().positive().optional(),
  /** Whether a new game here starts with magic on; the player may change it before starting. */
  magicByDefault: z.boolean(),
  /** A night's job checks at camp (Sam's call, Camp). */
  camp: CampContentSchema,
  /** What thieves take from a parked rig with no one in it: percents of each. */
  thieves: z.strictObject({
    spare: PercentSchema,
    tank: PercentSchema,
    bullets: PercentSchema,
    scrap: PercentSchema,
  }),
  /** The percent of that they take where a hired guard fought for the rig (Sam's call). */
  thievesGuarded: PercentSchema,
  /** The encounter panel's threat readout (Sam's call, Threat readout). */
  threat: z.strictObject({
    /** Trial fights per way of fighting: enough that the odds hold steady. */
    trialFights: z.int().min(1),
    /** Trial fights run between paints, so the page stays responsive while they run. */
    sliceFights: z.int().min(1),
    /** Easiest first; the last must name any odds. */
    dangers: z
      .array(ThreatDangerSchema)
      .min(1)
      .refine(
        (ds) => ds.at(-1)?.minWinRate === 0 && ds.at(-1)?.downBelow === undefined,
        'the last danger must name any odds',
      ),
  }),
});
export type WastesContent = z.infer<typeof WastesContentSchema>;
