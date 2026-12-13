import { z } from 'zod';
import { DiceSchema, IdSchema } from '../common.ts';
import { OperatorSchema, SpiritDesignSchema } from './operator.ts';
import { VehicleSizeSchema } from './vehicles.ts';
import { CreatureSchema } from './creatures.ts';

const CellSchema = z.strictObject({ x: z.int().min(0), y: z.int().min(0) });

/** One device's state in a network: what a one-shot program did, until when (null for good). */
const DeviceStateSchema = z.strictObject({
  state: z.enum(['off', 'sabotaged', 'unlocked', 'locked']),
});

/** What's been done to a crawl site's network (4.1.4, 4.1.5, 4.2). */
export const NetStateSchema = z.strictObject({
  /** Devices by key, as one-shot programs left them. */
  devices: z.record(z.string(), DeviceStateSchema),
  /** Alert the Network actions taken (two set off the alert), and botched checks (two make one). */
  alertSteps: z.int().min(0),
  botches: z.int().min(0),
  /** Defenders fragged (Demons) or knocked out (watchdogs), until this mission minute. */
  fragged: z.record(z.string(), z.int().min(0)),
  /** Damage each defender has taken. */
  damage: z.record(z.string(), z.int().min(0)),
  /** Datafiles copied out of each level's server, and decrypted there. */
  files: z.record(z.string(), z.strictObject({ taken: z.int().min(0), decrypted: z.int().min(0) })),
  /** Levels Analyzed (map, traps, foes shown) and sealed against wanderers. */
  analyzed: z.array(z.int().min(0)),
  sealed: z.array(z.int().min(0)),
});
export type NetState = z.infer<typeof NetStateSchema>;

/** A hacker jacked into a network (4.1.2, 4.2): where, how, this round's actions, and what runs. */
export const NetSessionSchema = z.strictObject({
  site: IdSchema,
  level: z.int().min(0),
  hacker: IdSchema,
  /** The node the avatar is in: "server" or a device key. */
  node: z.string(),
  via: z.enum(['cable', 'wireless', 'remote']),
  /** The jack point: the device or terminal's square. */
  jack: z.strictObject({ level: z.int().min(0), at: CellSchema }),
  round: z.int().min(1),
  main: z.boolean(),
  move: z.boolean(),
  /** The Hacker Edge's free cyberspace Main Action (4.2.3), used this round. */
  free: z.boolean(),
  /** Deck Shielding left (3.7.0). */
  shield: z.int().min(0),
  /** Ongoing programs: the verb, subject, and the node they hold. */
  running: z.array(
    z.strictObject({
      verb: IdSchema,
      subject: IdSchema,
      node: z.string(),
      /** Glitch runs out after this round (4.3.4). */
      until: z.int().min(1).nullable(),
    }),
  ),
  /** Knocked out by Stun: unconscious until this mission minute (4.1.5). */
  outUntil: z.int().min(0).nullable(),
  log: z.array(z.string()),
});
export type NetSession = z.infer<typeof NetSessionSchema>;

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
  /** 1 in N chance of an encounter on entering a hex, by its danger. */
  encounterOdds: z.strictObject({
    road: z.int().min(1),
    ordinary: z.int().min(1),
    dangerous: z.int().min(1),
  }),
  encounters: z.array(WastesEncounterSchema).min(1),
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

/** The Chrome Wastes world's authored content (data/content/chrome/wastes.json). */
export const WastesContentSchema = z.strictObject({
  contract: z.strictObject({
    name: z.string().min(1),
    issuer: IdSchema,
    source: IdSchema,
    briefing: z.string().min(1),
    completion: z.string().min(1),
    delivery: z.string().min(1),
  }),
  terrains: z.array(WastesTerrainSchema).min(1),
  maps: z.array(WastesMapSchema).min(1),
  machines: z.array(MachineSchema),
  /** The magical world's creatures (8f2; data/content/chrome/creatures.json). */
  creatures: z.array(CreatureSchema).default([]),
  /** Where a game in the magical world starts (8f2; data/content/chrome/magic-world.json). */
  magicStart: z
    .strictObject({ map: IdSchema, col: z.int().min(0), row: z.int().min(0) })
    .optional(),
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
    /**
     * A trade post with no fuel for sale barters it for scrap (Sam's call): so many units a day,
     * at so many times the local fuel price.
     */
    barter: z.strictObject({ unitsPerDay: z.number().positive(), priceTimes: z.int().min(1) }),
  }),
  /** 1 in N chance of a special component from each foe vehicle wrecked (Sam's call). */
  salvage: z.strictObject({ componentOdds: z.int().min(1) }),
  /**
   * Roadside wrecks (Sam's call): 1 in N of a map's open hexes by danger holds one, the fuel the
   * crew siphons from it, and 1 in N that siphoning brings the map's encounter.
   */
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
});
export type WastesContent = z.infer<typeof WastesContentSchema>;

/** A Chrome Wastes game in progress, as saved. Operators are the world's own copies. */
export const WastesWorldSchema = z.strictObject({
  kind: z.literal('chrome-wastes-world'),
  contract: z.enum(['available', 'active', 'completed']).default('available'),
  version: z.literal(1),
  /** Magic on for this game, set at its start (Sam's call, Chrome Wastes magic). */
  magic: z.boolean().default(false),
  rng: z.tuple([z.int(), z.int(), z.int(), z.int()]),
  map: IdSchema,
  position: z.strictObject({ col: z.int().min(0), row: z.int().min(0) }),
  day: z.int().min(1),
  /** Eighths of today already spent. */
  steps: z.int().min(0),
  crew: z.array(OperatorSchema).min(1),
  /** Everyone ever in the crew, the dead included (Sam's call, Joining a game). */
  enlisted: z.array(IdSchema).default([]),
  /** Fuel in the tank, and spare fuel in jerrycans in the bed. */
  rig: z.strictObject({
    hp: z.int().min(0),
    fuel: z.number().min(0),
    spare: z.number().min(0),
    /** The rig the crew built at the start (Sam's call, 9c); null for the stock rig. */
    design: z
      .strictObject({ model: IdSchema, fittings: z.array(IdSchema), weapons: z.array(IdSchema) })
      .nullable()
      .default(null),
    /** Mods built onto the rig, in the order they went on (3.9.4, and the house tiers). */
    mods: z.array(IdSchema).default([]),
    /**
     * Mods the stock rig came with, which need no upkeep (Sam's call, 2026-12-09). Each id
     * matches its first place in mods.
     */
    factory: z.array(IdSchema).default([]),
    /** Days each mod has gone without maintenance (2.8.3); missing means kept up. */
    backlog: z.record(IdSchema, z.int().min(1)).default({}),
  }),
  /** The party's bullets and scrap, kept in the rig. */
  stash: z.strictObject({
    bullets: z.int().min(0),
    scrap: z.int().min(0),
    /** Special components for mods (2.8.2). */
    components: z.int().min(0).default(0),
    /** Dollars' worth of cyber maintenance supplies (3.6.1.2, 3.6.4). */
    supplies: z.int().min(0).default(0),
    /** Remote link kits (Sam's call): a jack point a hacker can walk away from. */
    remoteLinks: z.int().min(0).default(0),
    /** Paydata copied out of networks (4.2.6 Copy File), each worth so many dollars. */
    paydata: z
      .array(z.strictObject({ site: IdSchema, value: z.int().min(0), holder: IdSchema }))
      .default([]),
    /** Cyber out of a body, kept to sell or reinstall: used, so no new-cyber bonus (3.6.1). */
    implants: z.array(z.strictObject({ id: IdSchema })).default([]),
    /**
     * Magic items found or bought (Sam's calls, Chrome Wastes magic items): known once identified
     * (6.4.1), linked to one operator at most (6.4.2), and a wand's charges left.
     */
    magic: z
      .array(
        z.strictObject({
          uid: IdSchema,
          item: IdSchema,
          identified: z.boolean(),
          linked: IdSchema.nullable(),
          charges: z.int().min(0).nullable(),
        }),
      )
      .default([]),
    /** Grimoires, each one spell, and the shifts each mage has studied it (Sam's call). */
    grimoires: z
      .array(
        z.strictObject({
          uid: IdSchema,
          spell: IdSchema,
          studied: z.record(IdSchema, z.int().min(1)),
        }),
      )
      .default([]),
  }),
  /** Seeds each site's weekly stock. */
  stockSeed: z.int().default(0),
  /** Operators who came back from Mortal Injury and are Frail (2.5.1), and whether a physician has had their one try at curing it. */
  frail: z.array(z.strictObject({ id: IdSchema, tried: z.boolean() })).default([]),
  /** Living costs are paid up to this day; unpaid, the crew squats (3.2.1). */
  living: z
    .strictObject({ paidThrough: z.int().min(0), squatting: z.boolean() })
    .default({ paidThrough: 30, squatting: false }),
  /** Operators carrying a zombie infection (Sam's call, 8f2). */
  infected: z.array(IdSchema).default([]),
  /** A hacker in a crawl site's network (Sam's calls: Networks), if one is jacked in. */
  net: NetSessionSchema.nullable().default(null),
  /** The crew inside a crawl site, if it is (Sam's calls: Crawl sites). */
  crawl: z
    .strictObject({
      site: IdSchema,
      level: z.int().min(0),
      at: z.strictObject({ x: z.int().min(0), y: z.int().min(0) }),
      facing: z.enum(['n', 'e', 's', 'w']),
      /** Mission time inside, in minutes (2.2.3). */
      minutes: z.int().min(0),
      /** Seen by a camera: wandering foes come more often. */
      alerted: z.boolean(),
      /** Squares seen, by level. */
      seen: z.record(z.string(), z.array(z.string())),
      /** A hacker left jacked in behind the crew, and a dropped remote link (Sam's calls). */
      hacker: z
        .strictObject({ id: IdSchema, level: z.int().min(0), at: CellSchema })
        .nullable()
        .default(null),
      link: z
        .strictObject({ level: z.int().min(0), at: CellSchema })
        .nullable()
        .default(null),
      /** A fight waiting to start: placed foes, a sentry gun, or wanderers. */
      fight: z
        .strictObject({
          key: z.string().nullable(),
          foes: WastesEncounterSchema.nullable(),
          sentry: IdSchema.nullable(),
          /** A boss fight: the rung. */
          rung: IdSchema.nullable().default(null),
          count: z.int().min(1),
        })
        .nullable(),
    })
    .nullable()
    .default(null),
  /** The boss ladder: the rungs beaten, and whether the ending has been seen. */
  ladder: z
    .strictObject({ beaten: z.array(IdSchema), ended: z.boolean() })
    .default({ beaten: [], ended: false }),
  /** Each crawl site's state: its stocking, and what's been done there (keys of features, locks). */
  sites: z
    .record(
      IdSchema,
      z.strictObject({
        epoch: z.int().min(0),
        done: z.array(z.string()),
        unlocked: z.array(z.string()),
        spotted: z.array(z.string()),
        /** Its foes all beaten this stocking, and the crew paid for it (2.7.0). */
        cleared: z.boolean().default(false),
        /** Its network (Chrome Wastes: Networks): what's been done to it this stocking. */
        net: NetStateSchema.default({
          devices: {},
          alertSteps: 0,
          botches: 0,
          fragged: {},
          damage: {},
          files: {},
          analyzed: [],
          sealed: [],
        }),
      }),
    )
    .default({}),
  /** Each operator's Access for the day (4.1.3), refreshed each morning. */
  access: z.record(IdSchema, z.int().min(0)).default({}),
  /** Each mage's Mage Effort left for the day (6.1.1), refreshed each morning. */
  effort: z.record(IdSchema, z.int().min(0)).default({}),
  /** System Strain each operator has taken past their cyber's (2.5.2), eased a point a night. */
  strain: z.record(IdSchema, z.int().min(0)).default({}),
  /** Each summoner's Summoner Effort left for the day (6.2.1). */
  summonEffort: z.record(IdSchema, z.int().min(0)).default({}),
  /**
   * Ritually summoned spirits serving the crew (6.2.3.1): whose, the design they were summoned
   * from, the Effort they hold, their hit points, and whether they're called or dismissed.
   */
  spirits: z
    .array(
      z.strictObject({
        id: IdSchema,
        summoner: IdSchema,
        design: SpiritDesignSchema,
        cost: z.int().min(1),
        hp: z.int().min(0),
        called: z.boolean(),
      }),
    )
    .default([]),
  /** Uses today of spells whose Strain grows each use ("operator:spell"), cleared each morning. */
  spellUses: z.record(z.string(), z.int().min(1)).default({}),
  /** Each operator's cyber ("operator:system"): when maintenance is due, and any malfunction. */
  cyberCare: z
    .record(z.string(), z.strictObject({ due: z.int().min(0), malfunction: IdSchema.nullable() }))
    .default({}),
  /** Hex keys seen, by map. */
  explored: z.record(IdSchema, z.array(z.string())),
  /** Wrecks already siphoned, as hex keys by map; where wrecks lie follows from stockSeed. */
  siphoned: z.record(IdSchema, z.array(z.string())).default({}),
  /** Fuel bartered for scrap at a trade post: where, on which day, and how many units. */
  bartered: z
    .strictObject({ site: IdSchema, day: z.int().min(1), units: z.number().min(0) })
    .nullable()
    .default(null),
  /** Today's encounter checks already made by scouting drones: hex key to table line, or -1. */
  scouted: z.record(z.string(), z.int().min(-1)),
  /** Drones flown today, as "operator:index". */
  dronesFlown: z.array(z.string()),
  /** An encounter waiting to be fought or passed by. */
  encounter: z
    .strictObject({
      entry: z.int().min(0),
      count: z.int().min(1),
      hostile: z.boolean(),
      /** Seen coming by a scout: the fight opens at far range. */
      scouted: z.boolean(),
      /** Pursuers who caught the rig, or foes who stopped it: no more running. */
      caught: z.boolean().default(false),
    })
    .nullable(),
  log: z.array(z.string()),
  over: z.boolean(),
});
export type WastesWorld = z.infer<typeof WastesWorldSchema>;
