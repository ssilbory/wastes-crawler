import armor from '../../data/cwn-srd/armor.json';
import armorMods from '../../data/cwn-srd/armor-mods.json';
import backgrounds from '../../data/cwn-srd/backgrounds.json';
import chromeSyndromes from '../../data/cwn-srd/chrome-syndromes.json';
import complications from '../../data/cwn-srd/complications.json';
import cyberware from '../../data/cwn-srd/cyberware.json';
import cyberwareMods from '../../data/cwn-srd/cyberware-mods.json';
import droneFittings from '../../data/cwn-srd/drone-fittings.json';
import droneMods from '../../data/cwn-srd/drone-mods.json';
import drones from '../../data/cwn-srd/drones.json';
import edges from '../../data/cwn-srd/edges.json';
import foci from '../../data/cwn-srd/foci.json';
import gearBudgets from '../../data/cwn-srd/gear-budgets.json';
import gear from '../../data/cwn-srd/gear.json';
import installTiers from '../../data/cwn-srd/install-tiers.json';
import npcs from '../../data/cwn-srd/npcs.json';
import skills from '../../data/cwn-srd/skills.json';
import vehicleFittings from '../../data/cwn-srd/vehicle-fittings.json';
import vehicleMods from '../../data/cwn-srd/vehicle-mods.json';
import vehicles from '../../data/cwn-srd/vehicles.json';
import cyberdecks from '../../data/cwn-srd/cyberdecks.json';
import programSubjects from '../../data/cwn-srd/program-subjects.json';
import programVerbs from '../../data/cwn-srd/program-verbs.json';
import demons from '../../data/cwn-srd/demons.json';
import watchdogs from '../../data/cwn-srd/watchdogs.json';
import servers from '../../data/cwn-srd/servers.json';
import weaponMods from '../../data/cwn-srd/weapon-mods.json';
import weapons from '../../data/cwn-srd/weapons.json';
import spells from '../../data/cwn-srd/spells.json';
import { overcastTable as overcasting } from './overcasting.ts';
import spiritForms from '../../data/cwn-srd/spirit-forms.json';
import spiritPowers from '../../data/cwn-srd/spirit-powers.json';
import gracedArts from '../../data/cwn-srd/graced-arts.json';
import artPoints from '../../data/cwn-srd/art-points.json';
import cyberRules from '../../data/content/chrome/cyber-rules.json';
import droneRules from '../../data/content/chrome/drone-rules.json';
import vehicleRules from '../../data/content/chrome/vehicle-rules.json';
import modRules from '../../data/content/chrome/mod-rules.json';
import magicRules from '../../data/content/chrome/magic-rules.json';
import wastes from '../../data/content/chrome/wastes.json';
import creatures from '../../data/content/chrome/creatures.json';
import magicWorld from '../../data/content/chrome/magic-world.json';
import crawl from '../../data/content/chrome/crawl.json';
import ladder from '../../data/content/chrome/ladder.json';
import jobs from '../../data/content/chrome/jobs.json';
import networks from '../../data/content/chrome/networks.json';
import figures from '../../data/content/chrome/figures.json';
import fightGrounds from '../../data/content/chrome/fight-grounds.json';
import foeRoles from '../../data/content/chrome/foe-roles.json';
import starterCrew from '../../data/content/chrome/starter-crew.json';
import { StarterCrewSchema, type StarterCrew } from './schemas/cwn/starter-crew.ts';
import {
  ChromeFiguresSchema,
  CrawlContentSchema,
  FightGroundsSchema,
  FoeRolesSchema,
  JobsContentSchema,
  LadderContentSchema,
  NetworkContentSchema,
  CwnSchemas,
  CyberRulesSchema,
  DroneRulesSchema,
  ModRulesSchema,
  VehicleRulesSchema,
  MagicRulesSchema,
  WastesContentSchema,
  type ChromeFigures,
  type CrawlContent,
  type FightGrounds,
  type FoeRoles,
  type JobsContent,
  type LadderContent,
  type NetworkContent,
  type CwnData,
  type CyberRules,
  type DroneRules,
  type ModRules,
  type VehicleRules,
  type MagicRules,
  type WastesContent,
} from './schemas/cwn/index.ts';
import { parseShipped } from './shipped.ts';

/** Every data/cwn-srd file, by its key in CwnData, before parsing. */
export const SHIPPED_CWN: Record<keyof CwnData, unknown> = {
  skills,
  edges,
  foci,
  backgrounds,
  'gear-budgets': gearBudgets,
  armor,
  'armor-mods': armorMods,
  weapons,
  'weapon-mods': weaponMods,
  gear,
  cyberware,
  'cyberware-mods': cyberwareMods,
  'install-tiers': installTiers,
  complications,
  'chrome-syndromes': chromeSyndromes,
  drones,
  'drone-fittings': droneFittings,
  'drone-mods': droneMods,
  vehicles,
  'vehicle-fittings': vehicleFittings,
  'vehicle-mods': vehicleMods,
  npcs,
  cyberdecks,
  'program-subjects': programSubjects,
  'program-verbs': programVerbs,
  demons,
  watchdogs,
  servers,
  spells,
  overcasting,
  'spirit-forms': spiritForms,
  'spirit-powers': spiritPowers,
  'graced-arts': gracedArts,
  'art-points': artPoints,
};

/** Parses every data/cwn-srd file with its schema (see parseShipped); throws on the first invalid file. */
export function loadCwnSrd(): CwnData {
  const out = {} as Record<keyof CwnData, unknown>;
  for (const name of Object.keys(CwnSchemas) as (keyof CwnData)[]) {
    out[name] = parseShipped(CwnSchemas[name], SHIPPED_CWN[name]);
  }
  return out as CwnData;
}

/** The authored Chrome Wastes cyber rules (data/content/chrome/cyber-rules.json). */
export const SHIPPED_CYBER_RULES: unknown = cyberRules;

export function loadCyberRules(): CyberRules {
  return parseShipped(CyberRulesSchema, SHIPPED_CYBER_RULES) as CyberRules;
}

/** The authored Chrome Wastes drone fitting rules (data/content/chrome/drone-rules.json). */
export const SHIPPED_DRONE_RULES: unknown = droneRules;

export function loadDroneRules(): DroneRules {
  return parseShipped(DroneRulesSchema, SHIPPED_DRONE_RULES) as DroneRules;
}

/** The authored Chrome Wastes vehicle rules (data/content/chrome/vehicle-rules.json). */
export const SHIPPED_VEHICLE_RULES: unknown = vehicleRules;

export function loadVehicleRules(): VehicleRules {
  return parseShipped(VehicleRulesSchema, SHIPPED_VEHICLE_RULES) as VehicleRules;
}

/** The authored Chrome Wastes gear mod rules (data/content/chrome/mod-rules.json). */
export const SHIPPED_MOD_RULES: unknown = modRules;

export function loadModRules(): ModRules {
  return parseShipped(ModRulesSchema, SHIPPED_MOD_RULES) as ModRules;
}

/** The authored Chrome Wastes spell rules (data/content/chrome/magic-rules.json). */
export const SHIPPED_MAGIC_RULES: unknown = magicRules;

export function loadMagicRules(): MagicRules {
  return parseShipped(MagicRulesSchema, SHIPPED_MAGIC_RULES) as MagicRules;
}

/** The CWN SRD with Sam's house magic folded in (8g): its spells, spirit forms, and powers. */
export function withHouseMagic(cwn: CwnData, magic: MagicRules): CwnData {
  return {
    ...cwn,
    spells: [...cwn.spells, ...magic.house.spells],
    'spirit-forms': [...cwn['spirit-forms'], ...magic.house.forms],
    'spirit-powers': [...cwn['spirit-powers'], ...magic.house.powers],
  };
}

/** The Chrome Wastes world: maps, foes, travel, fuel, and money (data/content/chrome/wastes.json). */
export const SHIPPED_WASTES: unknown = {
  ...wastes,
  // The magical world's creatures and maps (8f2) ride along with the wastes' own.
  creatures: creatures.creatures,
  captives: [...wastes.captives, ...magicWorld.captives],
  maps: [...wastes.maps, ...magicWorld.maps],
  magicStart: magicWorld.start,
  magicMaps: magicWorld.maps.map((m) => m.id),
};

export function loadWastes(): WastesContent {
  return parseShipped(WastesContentSchema, SHIPPED_WASTES) as WastesContent;
}

/** The Chrome Wastes' crawl sites, traps, and sentry guns (data/content/chrome/crawl.json). */
export const SHIPPED_CRAWL: unknown = crawl;

export function loadCrawl(): CrawlContent {
  return parseShipped(CrawlContentSchema, SHIPPED_CRAWL) as CrawlContent;
}

/** How everyone in a fight on foot is drawn (data/content/chrome/figures.json). */
export const loadChromeFigures = (): ChromeFigures =>
  parseShipped(ChromeFiguresSchema, figures) as ChromeFigures;

/** The cover on the ground of a fight on foot (data/content/chrome/fight-grounds.json). */
export const loadFightGrounds = (): FightGrounds =>
  parseShipped(FightGroundsSchema, fightGrounds) as FightGrounds;

/** How foes fight on foot (data/content/chrome/foe-roles.json). */
export const loadFoeRoles = (): FoeRoles => parseShipped(FoeRolesSchema, foeRoles) as FoeRoles;

/** Each world's boss ladder (data/content/chrome/ladder.json and magic-world.json). */
export const SHIPPED_LADDER: unknown = { ...ladder, magic: magicWorld.ladder };

export function loadLadder(): LadderContent {
  return parseShipped(LadderContentSchema, SHIPPED_LADDER) as LadderContent;
}

/** Each world's jobs (data/content/chrome/jobs.json and magic-world.json). */
export const SHIPPED_JOBS: unknown = {
  givers: [...jobs.givers, ...magicWorld.givers],
  jobs: [...jobs.jobs, ...magicWorld.jobs],
};

export function loadJobs(): JobsContent {
  return parseShipped(JobsContentSchema, SHIPPED_JOBS) as JobsContent;
}

/** The crawl sites' networks (data/content/chrome/networks.json). */
export const SHIPPED_NETWORKS: unknown = networks;

export function loadNetworks(): NetworkContent {
  return parseShipped(NetworkContentSchema, SHIPPED_NETWORKS) as NetworkContent;
}

/** The ready-made crew (data/content/chrome/starter-crew.json), issued only weapons there are. */
export function loadStarterCrew(shipped: unknown = starterCrew): StarterCrew {
  const crew = StarterCrewSchema.parse(shipped);
  for (const { name, issued } of crew)
    if (issued !== undefined && !weapons.some((w) => w.id === issued))
      throw new Error(`Starter ${name}: unknown weapon ${issued}`);
  return crew;
}
