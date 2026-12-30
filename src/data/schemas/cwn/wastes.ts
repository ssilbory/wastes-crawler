import { z } from 'zod';
import { IdSchema } from '../common.ts';
import { QuestStateSchema } from '../quest-core.ts';
import { OperatorSchema, SpiritDesignSchema } from './operator.ts';
import { NetSessionSchema, NetStateSchema } from './wastes-net.ts';
import { AwaySchema, EncounterSchema, HandoverSchema } from './wastes-away.ts';
import { GroupCountSchema, WastesEncounterSchema } from './wastes-foes.ts';
import { StashSchema } from './wastes-stash.ts';
import { CampPlanSchema } from './wastes-camp.ts';
import { PassengerSchema } from './passengers.ts';
import { AceModSchema, modWorkFields } from './wastes-mods.ts';
import { RideSchema } from './hideouts.ts';
import { FleetVehicleSchema } from './fleet.ts';

const CellSchema = z.strictObject({ x: z.int().min(0), y: z.int().min(0) });

/** The save's shape; src/game/cwn/wastes/save.ts brings older saves up to it. */
export const WASTES_SCHEMA_VERSION = 7;

/** A Chrome Wastes game in progress, as saved. Operators are the world's own copies. */
export const WastesWorldSchema = z.strictObject({
  kind: z.literal('chrome-wastes-world'),
  version: z.literal(WASTES_SCHEMA_VERSION),
  /** Magic on for this game, set at its start (Sam's call, Chrome Wastes magic). */
  magic: z.boolean().default(false),
  rng: z.tuple([z.int(), z.int(), z.int(), z.int()]),
  map: IdSchema,
  position: z.strictObject({ col: z.int().min(0), row: z.int().min(0) }),
  day: z.int().min(1),
  /** Eighths of today already spent. */
  steps: z.int().min(0),
  crew: z.array(OperatorSchema).min(1),
  /** NPCs riding along, each in one of the rig's seats, and a freed captive waiting on a seat. */
  passengers: z.array(PassengerSchema),
  freedCaptive: IdSchema.nullable(),
  /** Everyone ever in the crew, the dead included (Sam's call, Joining a game). */
  enlisted: z.array(IdSchema).default([]),
  /** Fuel in the tank, and spare fuel in jerrycans in the bed. */
  rig: z.strictObject({
    hp: z.int().min(0),
    fuel: z.number().min(0),
    spare: z.number().min(0),
    /** The rig as built at the start (Sam's call, 9c) or refitted since; null for the stock rig. */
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
    /**
     * Special components paid for each mod, in mods' order; older saves lack it and count each
     * mod's list price.
     */
    paid: z.array(z.int().min(0)).optional(),
    /** When each mod went on, in mods' order (see FittedMod's seq); 0, or missing, is oldest. */
    seq: z.array(z.int().min(0)).optional(),
    /** Ace Driver 2's free mod, kept apart from mods: it needs no upkeep (1.6.1). */
    ace: AceModSchema.optional(),
  }),
  /** The party's bullets and scrap, kept in the rig. */
  stash: StashSchema,
  /** The crew's vehicles besides the rig (Kept vehicles); stolen ones join it at the rig. */
  fleet: z.array(FleetVehicleSchema).default([]),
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
      /** Mission time inside, in minutes (2.1.3). */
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
          /** A boss's other guards, or a group's followers, beside the first kind. */
          also: z
            .array(z.strictObject({ foes: WastesEncounterSchema, count: z.int().min(1) }))
            .optional(),
          /** Its first kind leads the others (Mixed groups). */
          leads: z.literal(true).optional(),
          /** Met on the Known foes list: begun again after a reload, it isn't met twice. */
          counted: z.boolean().optional(),
          /** In a raid: which defenders, whether they haven't seen the party, and a free round. */
          raid: z
            .strictObject({
              kind: z.enum(['patrol', 'bunk', 'alarm']),
              sneaked: z.boolean(),
              first: z.boolean(),
            })
            .optional(),
        })
        .nullable(),
      /** A raid: alert 0-3, defenders left, the runner's round, the vehicle. */
      raid: z
        .object({
          hideout: IdSchema,
          alert: z.int().min(0).max(3),
          pool: z.int().min(0),
          runnerAt: z.int().min(1).nullable(),
          ride: RideSchema.nullable(),
        })
        .nullable()
        .default(null),
    })
    .nullable()
    .default(null),
  /** The jobs taken, by id (docs/rules-adaptation.md, Chrome Wastes: Jobs). */
  quests: z.record(IdSchema, QuestStateSchema).default({}),
  /** The boss ladder: the rungs beaten, and whether the ending has been seen. */
  ladder: z
    .strictObject({ beaten: z.array(IdSchema), ended: z.boolean() })
    .default({ beaten: [], ended: false }),
  /** Raider camps whose lead the crew has bought, by id. */
  leads: z.array(IdSchema).default([]),
  /** Raider camps raided: taken, the defenders left, and what became of their vehicle. */
  hideouts: z
    .record(
      IdSchema,
      z.strictObject({
        taken: z.boolean(),
        defendersLeft: z.int().min(0),
        /** Their vehicle was driven off. */
        ran: z.boolean(),
        /** Their vehicle was wrecked in a vehicle raid. */
        wrecked: z.literal(true).optional(),
      }),
    )
    .default({}),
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
  /** Hexes a party on foot searched for scrap on one day, as "map:col,row". */
  searched: z
    .strictObject({ day: z.int().min(1), hexes: z.array(z.string()) })
    .nullable()
    .default(null),
  /** Fuel bartered for scrap at trade posts on one day: units by site. */
  bartered: z
    .strictObject({ day: z.int().min(1), units: z.record(IdSchema, z.number().min(0)) })
    .nullable()
    .default(null),
  /** Today's encounter checks already made by scouting drones: hex key to table line, or -1. */
  scouted: z.record(z.string(), z.int().min(-1)),
  /** How many the drones counted where a scouted line brings a group, by hex key. */
  scoutedGroups: z.record(z.string(), GroupCountSchema).default({}),
  /** Drones flown today, as "operator:index". */
  dronesFlown: z.array(z.string()),
  /** An encounter waiting to be fought or passed by. */
  encounter: EncounterSchema.nullable(),
  /** The crew split, some on foot and the rig parked; null with everyone at the rig. */
  away: AwaySchema.nullable().default(null),
  /** Play moved from a lost party to the rig, and the player hasn't been told yet. */
  handover: HandoverSchema.nullable().default(null),
  /** Each kind of foe the crew has met ("kind:id"), and how many fights met and won against it. */
  foes: z.record(z.string(), z.strictObject({ met: z.int().min(0), beaten: z.int().min(0) })),
  /** Operators with new levels not yet shown: their level and maximum hit points before them. */
  levelUps: z.record(IdSchema, z.strictObject({ level: z.int().min(1), maxHp: z.int().min(1) })),
  log: z.array(z.string()),
  over: z.boolean(),
  /** The last camp plan confirmed, which travel's automatic camp reuses (Sam's call, Camp). */
  campPlan: CampPlanSchema.nullable().default(null),
  ...modWorkFields,
});
export type WastesWorld = z.infer<typeof WastesWorldSchema>;
