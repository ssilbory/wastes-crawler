// Chrome Wastes battle state (vendor/cwn-srd/ 2.4.0 Combat), played in range bands. The engine
// mutates the Battle it owns.
import type { CwnShock, Drone, Trauma } from '../../../data/schemas/cwn/index.ts';
import type { Dice } from '../../../data/schemas/index.ts';
import type { Band } from '../../../rules/cwn/bands.ts';
import type { Suppress } from '../../../rules/cwn/fire.ts';
import type { BattleEvent } from './events.ts';
import type { Biomonitor, HeatCells, ShockBurst } from './gear-kit.ts';
import type { Intent } from './foe-intents.ts';
import type { GracedKit, ReflexKit } from './graced-kit.ts';
import type { WandKit } from './item-kit.ts';
import type { Look } from './look.ts';
import type { MageKit, SpellState, SpiritTraits, SummonKit } from './magic-kit.ts';
import type { MoraleChecks } from './morale.ts';
import type { Pinned } from './pins.ts';
import type { Role } from './roles.ts';
import type { Ground } from './spots.ts';
import type { Shielding, TeamState } from './team.ts';
import type { Arrival, Runner, Wave } from './waves.ts';
import type { ZombieKit } from './zombie-kit.ts';

export type { BattleEvent } from './events.ts';
export type { GracedKit, ReflexKit } from './graced-kit.ts';
export type { WandKit } from './item-kit.ts';
export type { MageKit, PreparedSpell, SpellState, SpiritTraits, SummonKit } from './magic-kit.ts';
export type { ZombieKit } from './zombie-kit.ts';

export type Side = 'party' | 'enemy';

/** One way to attack, with its bonuses folded in. */
export interface CombatWeapon {
  id: string;
  name: string;
  /** Melee (needs the melee band) or ranged (shot or thrown, by range). */
  melee: boolean;
  /** d20 bonus: attack bonus, attribute, and skill (-2 untrained), or an NPC's line. */
  hit: number;
  damage: Dice;
  /** Added to damage: attribute, Punch skill unarmed, Killing Blow, Armsmaster or Deadeye. */
  damageBonus: number;
  /** The attribute modifier and bonuses Shock adds (2.4.6.4). */
  shockBonus: number;
  shock: CwnShock | null;
  trauma: Trauma | null;
  traumaBonus: number;
  /** Can make Traumatic Hits on drones and machines (3.4.4 "!"). */
  vsMachines: boolean;
  /** A heavy or vehicle-only weapon, which can hurt armored vehicles (3.9.0 "*"). */
  heavy: boolean;
  /** Mounted on a vehicle: fired by a gunner aboard, with no moving penalty (3.9.3). */
  mounted: boolean;
  nonLethal: boolean;
  range: { normal: number; max: number } | null;
  twoHanded: boolean;
  burst: boolean;
  /** Can fire to suppress, with this under it (fire.ts). */
  suppress?: Suppress;
  /** Rounds a magazine holds, or null for weapons that never reload. */
  magazine: number | null;
  /** Rounds loaded now. */
  loaded: number | null;
  /** Reloads with a Move action (§), or On Turn with Shoot-1. */
  quickReload: boolean;
  /** Integral Toxins (3.4.5): damage and Shock added against all but drones and machines. */
  toxin?: { damage: number; shock: number };
  /** Shock Burst, and Thermal Charge's cells (3.4.5). */
  shockBurst?: ShockBurst;
  heat?: HeatCells;
  /** A firearm on its wielder's working Gunlink (3.6.7.5), which sees past some cover. */
  gunlink?: true;
}

export type Status =
  | 'up'
  | 'mortal'
  | 'stable'
  | 'down'
  | 'dead'
  | 'destroyed'
  | 'fled'
  /** A machine hacking turned off: Glitched for a while, or Deactivated or Sabotaged (4.3.4). */
  | 'disabled';

/** What an operator hacks with in a fight (4.2.2): their deck, link, skill, and loaded Verbs. */
export interface HackKit {
  cpu: number;
  /** The Verbs loaded with their Access cost and check modifier, if the Drone Subject is loaded too. */
  verbs: Record<string, { name: string; access: number; checkMod: number }>;
  program: number | null;
  int: number;
  /** Link penalties, wireless included (4.1.2). */
  penalty: number;
  /** The Hacker Edge's free cyberspace Main Action (4.2.3). */
  hacker: boolean;
}

export interface Combatant {
  id: string;
  name: string;
  side: Side;
  /**
   * A rogue machine is a feral drone fighting for itself (Sam's call); a vehicle carries the rest.
   * A passenger is an NPC with the crew who never acts and doesn't keep the fight going.
   * An NPC on the crew's side is a hired guard, whom the game plays.
   */
  kind: 'operator' | 'passenger' | 'drone' | 'npc' | 'machine' | 'vehicle' | 'spirit';
  band: Band;
  hp: number;
  maxHp: number;
  /** Damage Soak left this fight (3.3.1). */
  soak: number;
  rangedAc: number;
  meleeAc: number;
  traumaTarget: number;
  weapons: CombatWeapon[];
  /** NPCs make this many attacks with one Main action ("+8m x 2"). */
  attacksPerAction: number;
  /** Spare rounds carried for reloading (bullets); null for unlimited (NPCs). */
  spareRounds: number | null;
  /** The Dex modifier for side initiative (2.4.2), and Alert's roll-twice (1.6.1). */
  dexModifier: number;
  alert: boolean;
  /** Heal skill for first aid, Drive for drones, Shoot for quick reloads; null untrained. */
  skills: Readonly<Record<string, number>>;
  intDexModifier: number;
  /** NPC Morale (5.2.0); null for PCs, who never check it. */
  morale: number | null;
  /** NPC save target, or the operator's Physical save. */
  physicalSave: number;
  /** NPC save target, or the operator's Mental save (spells, 6.1.3.5). */
  mentalSave: number;
  /** NPC save target, or the operator's Luck save (wrecks and crashes, 2.4.8.1). */
  luckSave: number;
  hasMedkit: boolean;
  status: Status;
  /** Took a Traumatic Hit this fight (2.5.6). */
  traumatized: boolean;
  /** Full rounds since falling Mortally Wounded (2.5.1), and the round of the fall. */
  mortalRounds: number;
  fellRound?: number;
  /** In cover, in a fight with no ground laid; on ground, the spot they hold instead (spots.ts). */
  cover: boolean;
  spot?: string;
  /** An operator's team moves in force; on a foe, who has marked it (team.ts). */
  team?: TeamState;
  markedBy?: string;
  /** What an operator shields a friend with, and a foe's skill bonus against it (2.4.5.1). */
  shielding?: Shielding;
  skillBonus?: number;
  /** Pinned down until the end of their next turn, on foot (pins.ts). */
  pinned?: Pinned;
  /** Without a mind to scare, by its content. */
  mindless?: true;
  /** Immune to melee Shock (Close Combatant). */
  ignoresMeleeShock: boolean;
  /** Ignores the first Shock each round (Dermal Armor II and III). */
  ignoresFirstShock: boolean;
  /** Pistols suffer no penalty in melee (Close Combatant). */
  pistolsInMelee: boolean;
  /** For drones: the operator flying them, and whether they fight on their own. */
  pilot: string | null;
  autonomous: boolean;
  /** Chassis movement data for the drone's silhouette. */
  droneMove?: Drone['move'] | null;
  /** A vehicle's Armor, taken off damage after Traumatic Hits (2.4.8). */
  armor: number;
  immunity: 'none' | 'heavy-only' | 'tank';
  /** What it was built from, for drawing it; absent on operators, drones, spirits, and vehicles. */
  look?: Look;
  /** A vehicle's SRD model, for drawing it (src/render/cwn-field.ts). */
  model?: string;
  /** A vehicle's Speed, added to its driver's checks (3.9.0). */
  speed: number;
  /** The vehicle this combatant rides in, if any. */
  aboard: string | null;
  /** At the wheel: the driver's Main action goes to control (2.4.8). */
  driving: boolean;
  /** Attack bonus with a mounted gun: attack bonus, Dex, and Shoot (3.9.3). */
  gunnery: number;
  // Per-turn and per-round state.
  /** A vehicle's mounts already fired this turn, by index. */
  mountsFired: number[];
  /** A driver's stunt this turn, such as a ram. */
  stunt: boolean;
  /** Unopposed driving for range, already used this turn. */
  rangeSet?: boolean;
  /** A sentry gun bolted in place: it can't move. */
  fixed: boolean;
  /** A ladder boss: it never runs from a fight (Sam's call, Boss ladder). */
  boss?: boolean;
  /** The leader of a group met on the road (Mixed groups), whatever its kind's role. */
  leads?: true;
  /** How a foe fights on foot; without one, as its weapons say (roles.ts). */
  role?: Role;
  /** Frail (2.5.1): dropped to 0 HP again by a lethal hit, they die. */
  frail: boolean;
  /** A vehicle with a Ram Plate (Sam's call). */
  ramPlate: boolean;
  /** Character level (NPCs and machines: 0), for the difficulty of hacking their drones (4.2.2). */
  level: number;
  /** A mage's spells (6.1.3), and the spells on this combatant. */
  mage: MageKit | null;
  /** A summoner's spirits to call (6.2), or, on a spirit, what it is. */
  summon: SummonKit | null;
  spirit: SpiritTraits | null;
  /** A Graced's arts (6.3.1.1), and Enhanced Reflexes or Alacrity (3.6.7.7). */
  graced: GracedKit | null;
  reflexes: ReflexKit | null;
  /** Biostabilizing on the suit they wear (3.3.4). */
  biomonitor?: Biomonitor | null;
  /** Linked wands (6.4.3). */
  wands: WandKit[];
  /** A zombie's ways (8f2). */
  zombie: ZombieKit | null;
  /** NPC save target, or the operator's Evasion save (Ensnare). */
  evasionSave: number;
  spell: SpellState;
  /** System Strain taken this fight and room left for more (2.5.2); null if it isn't tracked. */
  strain: { taken: number; room: number } | null;
  /** Uses today of spells whose Strain grows with each use, by spell. */
  dayUses: Record<string, number>;
  /** The round it last lost hit points: no casting that round (6.1.3.2). */
  hurtRound: number | null;
  /** Hacking in a fight (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Hacking in fights). */
  kit: HackKit | null;
  /** A drone or machine that can be hacked wirelessly; sentry guns can't (4.3.3). */
  hackable: boolean;
  /** Held with Hijack by this combatant (or the Warden), and the foe it was last told to attack. */
  hijackedBy: string | null;
  order: string | null;
  /** Glitched until the end of this round (4.3.4). */
  glitchedUntil: number | null;
  blinded: boolean;
  deluded: boolean;
  /** The Hacker Edge's free cyberspace action, used this turn. */
  freeHack: boolean;
  mainUsed: boolean;
  moveUsed: boolean;
  shockIgnoredThisRound: boolean;
  charging: boolean;
  totalDefense: boolean;
  withdrawn: boolean;
}

export interface Battle {
  round: number;
  /** The side acting now; party wins initiative ties. */
  turn: Side;
  first: Side;
  combatants: Combatant[];
  log: string[];
  /** Every attack's result, for the floats; absent in battles begun before it was kept. */
  events?: BattleEvent[];
  /** Ongoing hacking programs (4.3.4): who runs them, the Verb, the target, and when Glitch ends. */
  programs: { hacker: string; verb: string; target: string; until: number | null }[];
  /** Access left for the day, by hacker (4.1.3). */
  access: Record<string, number>;
  /** A defender who hacks the crew's drones (the Warden): their skill and Int. */
  warden: { skill: number; int: number } | null;
  /** Machines already Sabotaged (once a scene, 4.3.4). */
  sabotaged: string[];
  /** The crew's vehicle got away (Driving for range): the fight is over for those aboard. */
  escaped?: boolean;
  /** One of the crew's vehicles left the fight with some of them aboard (Kept vehicles). */
  droveAway?: boolean;
  /** The crew has answered the offer to leave the remaining foot foes. */
  roadExitAnswered?: boolean;
  /** End-of-turn effects still to run after a road exit choice. */
  endPhase?: { stage: 'hired' | 'held' | 'drones' | 'spirits'; next: number };
  /** Operators bitten by infecting zombies this fight (8f2). */
  bitten?: string[];
  /** A free round under way (2.4.2.2): who acts first once it ends, and the initiative line. */
  surprise?: { first: Side; log: string };
  /** The opening foes' Morale checks (5.2.1), and the crew's hired NPCs', once any are made. */
  moraleChecked: MoraleChecks;
  hiredMorale?: MoraleChecks;
  /** Foes still to come, and the waves that have joined. */
  waves?: Wave[];
  arrived?: Arrival[];
  /** No foe is up, but a wave is still to come, as the log has said. */
  lull?: boolean;
  /** The foe who leaves with a vehicle, and whether they got away. */
  runner?: Runner;
  /** The cover on the ground of a fight on foot. */
  ground?: Ground;
  /** What each foe means to do on its next turn, by id, on foot (foe-plans.ts). */
  plans?: Readonly<Record<string, Intent>>;
  winner: Side | null;
}
