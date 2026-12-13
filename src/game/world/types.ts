// The overland world state the game layer mutates. Saves turn it into WorldSave (save.ts).
import type {
  Character,
  CoachTrip,
  DungeonChart,
  DungeonState,
  Light,
  MajorProjectState,
  WorkingState,
  Siege,
  DefaultPreset,
  LootDice,
  MountSave,
  NpcSave,
  PendingEncounter,
  QuestState,
  Project,
  AlchemistState,
  BrewOrder,
  WizardOrder,
  WizardState,
  Commission,
  CraftsmanState,
  ComponentType,
  FactionState,
  Raising,
  ShopState,
  Region,
  TownLedger,
  WorldSave,
} from '../../data/schemas/index.ts';
import type { Hex } from '../../rules/hex.ts';
import type { ResourceDie } from '../../rules/resource-die.ts';
import type { Rng } from '../../rules/rng.ts';

export interface Member {
  id: string;
  character: Character;
  row: number;
  column: number;
  defaultAction: DefaultPreset;
  dead: boolean;
  frail: boolean;
  hungry: boolean;
  thirsty: boolean;
  sleepless: boolean;
  cold: boolean;
  slept: boolean;
  spellsCast: number;
  pointsSpent: number;
  form: number | null;
  effortDay: number;
  pendingXp: number;
  reviving: boolean;
  artUses: Record<string, number>;
  prayedDay: number | null;
  /** The day Die Hard last kept them up at 1 HP: once a day (1.6.0). */
  lastStandDay: number | null;
  /** A Beastmaster's companion sent away, ready to be called (1.5.4). */
  companion: NpcSave | null;
  /** A spell read from a scroll outside a fight, cast at the scroll's level (Phase 21). */
  unrolled?: { spell: string; level: number } | null | undefined;
  /** Hit points Feral Toughness adds to the maximum now (1.5.4). */
  toughness: number;
  purgeTries: string[];
  poisoned: boolean;
  disease: { id: string; nights: number; saves: number } | null;
}

/** A PC lost when the party fell: who they were, so the roster can't send them back. */
export type LostPc = WorldSave['lost'][number];
export type Npc = NpcSave;
export type Mount = MountSave;

export interface World {
  region: string;
  /** A custom map from the map editor the world is played on, or null for the campaign. */
  map: Region | null;
  /** The shipped realm the world is played on, or null for the campaign or a custom map. */
  realm: string | null;
  /** The realm's ending: reached and waiting to be shown, or seen (realm-end.ts). */
  realmEnd: 'reached' | 'seen' | null;
  rng: Rng;
  day: number;
  quarter: number;
  position: Hex;
  destination: Hex | null;
  visited: Set<string>;
  elsewhere: Record<string, string[]>;
  /** Hexes shown on the trade-route maps bought, by region. */
  routes: Record<string, string[]>;
  rations: ResourceDie;
  /** The water die, and whether today was spent partly in dry land (water.ts). */
  water: ResourceDie;
  dryDay: boolean;
  hikes: number;
  camp: WorldSave['camp'];
  noRecovery: boolean;
  lastTown: string;
  members: Member[];
  benched: Member[];
  /** PCs lost when the party fell (Sam's call): gone for good, never to rejoin this world. */
  lost: LostPc[];
  npcs: Npc[];
  mounts: Mount[];
  purse: number;
  loot: LootDice[];
  towns: Record<string, TownLedger>;
  /** What each shop has sold out of since its town's economy reset (shop-stock.ts). */
  shops: Record<string, ShopState>;
  climateDay: number;
  encounter: PendingEncounter | null;
  coach: CoachTrip | null;
  arenaDay: number | null;
  quests: Record<string, QuestState>;
  dungeon: DungeonState | null;
  /** The party's maps of dungeons it has left, by dungeon id (dungeon/chart.ts). */
  charted: Record<string, DungeonChart>;
  light: Omit<Light, 'torch' | 'lantern'> & { torch: ResourceDie; lantern: ResourceDie };
  rescues: string[];
  /** Freed captives waiting at home to run an institution not yet founded there. */
  waiting: { captive: string; name: string; town: string }[];
  raising: Raising;
  projects: Project[];
  workshops: string[];
  components: Record<string, number>;
  /** Salvaged fractions of a component short of a whole scrap part, by type (salvage.ts). */
  scrap: Partial<Record<ComponentType, number>>;
  countersigns: string[];
  /** Garrison posts beaten in a fight, by key (orders.ts). */
  beaten: string[];
  /** Pieces of countersigns found, by "<order>:<cell key>" (specials.ts). */
  pieces: string[];
  /** The Wastes warlords fallen, by id (warlords.ts). */
  warlords: string[];
  /** The party's Renown, not yet put into a project (major-projects.ts). */
  renown: number;
  /** Major projects under way or finished, by id. */
  majorProjects: Record<string, MajorProjectState>;
  /** Workings under way or standing (workings.ts). */
  workings: WorkingState[];
  /** The warlord's clock, crafter's notes, and the seal's fate (Phase 12d). */
  clock: number;
  notes: Record<string, 'found' | 'burned' | 'sold' | 'kept' | 'paid'>;
  ending: 'destroy' | 'give' | 'keep' | null;
  /** The day a guide last found food and a physician last gave strain-free first aid. */
  hirelingDays: { food: number | null; aid: number | null };
  deadShares: { name: string; owed: number }[];
  hireBans: Record<string, number>;
  /** Generated ruins and taken loot caches (Phase 12e). */
  ruins: Record<string, { seed: number; emptied: number | null }>;
  caches: string[];
  /** Locked vaults and boss chests not yet opened (chests.ts). */
  chests: WorldSave['chests'];
  /** Hidden sites (hidden-sites.ts): the seed that places them, and those found and used up. */
  sites: { seed: number; found: string[]; done: string[] };
  /** Ways down a tavern rumor has told the party of, by dungeon or ruin id. */
  rumors: string[];
  ordersEnded: string[];
  authority: string[];
  /** Sieges under way (Phase 23a; src/game/factions/siege.ts). */
  sieges: Siege[];
  raided: Record<string, number>;
  craftsmen: Record<string, CraftsmanState>;
  commissions: Commission[];
  alchemists: Record<string, AlchemistState>;
  brewOrders: BrewOrder[];
  wizards: Record<string, WizardState>;
  wizardOrders: WizardOrder[];
  /** Corpses lying where the last won fight was (Phase 14b). */
  corpses: WorldSave['corpses'];
  fallen: WorldSave['fallen'];
  surrendered: WorldSave['surrendered'];
  /** A freed captive waiting on room in the party, by id (rescue.ts). */
  freedCaptive: string | null;
  /** A pickup the party is too laden to carry, until it chooses what to leave (party-load.ts). */
  laden: WorldSave['laden'];
  performedDay: number | null;
  bestiary: string[];
  /** Faction state by id (Phase 13). */
  factions: Record<string, FactionState>;
  /** Adopt the Simulacular Visage, until the next dawn. */
  disguise: WorldSave['disguise'];
  /** When the Jade Palanquin fades, as a quarter counted from the world's start. */
  palanquin: number | null;
  /** Pact of Stone and Sea, for the rest of the scene. */
  pacts: WorldSave['pacts'];
  /** The hardcore options on (hardcore.ts). */
  hardcore: WorldSave['hardcore'];
  log: string[];
  /** Crafting failures from this session, for the on-screen notices. */
  craftFailures?: string[];
}

/** No light burning, nothing left in hand, and the kits ready to draw on. */
export const NO_LIGHT: World['light'] = {
  lit: null,
  torch: 0,
  lantern: 0,
  kitTorches: 0,
  kitsReady: true,
};

/** What a member does in a camp quarter (docs/rules-adaptation.md, Overland travel). */
export type Activity =
  | 'rest'
  | 'sleep'
  | 'forage'
  | 'hunt'
  | 'firewood'
  | 'make-camp'
  | 'watch'
  | 'craft'
  | 'fletch'
  | 'explore';

export type QuarterPlan =
  | { kind: 'hike'; leader: string | null; watcher: string | null }
  | { kind: 'camp'; activities: Record<string, Activity> };
