// Chrome Wastes battle state (vendor/cwn-srd/ 2.4.0 Combat), played in range bands. The engine
// mutates the Battle it owns.
import type {
  CwnShock,
  Drone,
  Overcast,
  SpellRule,
  SpiritDesign,
  SpiritForm,
  Trauma,
} from '../../../data/schemas/cwn/index.ts';
import type { Dice } from '../../../data/schemas/index.ts';
import type { Band } from '../../../rules/cwn/bands.ts';
import type { BattleEvent } from './events.ts';
import type { Biomonitor, HeatCells, ShockBurst } from './gear-kit.ts';
import type { GracedKit, ReflexKit } from './graced-kit.ts';
import type { WandKit } from './item-kit.ts';
import type { Look } from './look.ts';
import type { MoraleChecks } from './morale.ts';
import type { Ground } from './spots.ts';
import type { Arrival, Runner, Wave } from './waves.ts';
import type { ZombieKit } from './zombie-kit.ts';

export type { BattleEvent } from './events.ts';
export type { GracedKit, ReflexKit } from './graced-kit.ts';
export type { WandKit } from './item-kit.ts';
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

/** One spell a mage has prepared, as a fight needs it (6.1.3.5 and data/content/chrome/magic-rules.json). */
export interface PreparedSpell {
  id: string;
  name: string;
  effort: readonly ('none' | 'scene' | 'day')[];
  rule: SpellRule;
}

/** What a mage casts with in a fight (6.1.1 to 6.1.3). */
export interface MageKit {
  cast: number;
  level: number;
  /** The Con modifier, for overcasting (6.1.3.3), and Int, for Dispel's opposed check. */
  con: number;
  int: number;
  /** A Shoot attack's bonus (Arson), and the Heal skill (Heal Injury). */
  shootHit: number;
  heal: number;
  prepared: PreparedSpell[];
  overcastTable: readonly Overcast[];
  /** Effort the day had left as the fight began, Effort left now, and Effort committed for the day. */
  dayEffort: number;
  effort: number;
  dayCommitted: number;
  /** Spells cast this fight, in order (Blast's Strain, Stun's day Effort, once-a-scene spells). */
  castThisScene: string[];
  /** Disrupt's charge: the d8s the next touch adds, if one is held. */
  disrupt: number | null;
}

/** What a summoner summons with in a fight (6.2.1, 6.2.3.2). */
export interface SummonKit {
  summon: number;
  level: number;
  designs: SpiritDesign[];
  /** The manifestations (6.2.7), to read designs against. */
  forms: readonly SpiritForm[];
  /** Effort the day had left as the fight began, left now, and committed for the day. */
  dayEffort: number;
  effort: number;
  dayCommitted: number;
  /** The Cha modifier, for banishing (6.2.4). */
  cha: number;
  /** Immediate summonings this fight, each raising the next one's cost. */
  immediate: number;
  /** Hit dice of spirits already serving, against the level (6.2.3.1 step 3). */
  hitDice: number;
}

/** A summoned spirit (6.2.5 to 6.2.8). */
export interface SpiritTraits {
  summoner: string;
  /** Ritually summoned, so it stays with the crew after the fight. */
  ritual: boolean;
  hitDice: number;
  form: 'spirit' | 'physical';
  powers: string[];
  /** The summoner's level, which scales Curse and Favor. */
  level: number;
  /** It acts from this round (6.2.3.2 step 7). */
  readyRound: number;
  /** Curses, Favors, and snares laid this fight, each at most its hit dice. */
  uses: Record<string, number>;
  misleadRound: number | null;
  aura: number | null;
}

/** Spells on a combatant (6.1.3.5) and overcasting's after-effects (6.1.3.3). */
export interface SpellState {
  /** Blessed or Cursed through this round. */
  bless: number | null;
  curse: { penalty: number; until: number } | null;
  /** Slowed through this round, for so many d6s a round. */
  slow: { until: number; dice: number } | null;
  /** Hasted through this round, and the round the extra action was last taken. */
  haste: { until: number; usedRound: number | null } | null;
  /** This turn's Main action came from Haste, so it can't cast. */
  hasteAction: boolean;
  precog: boolean;
  /** Compulsion's command, carried out on its next turn. */
  compelled: 'attack-ally' | 'flee' | null;
  /** Loses its next Main action, or its whole next turn. */
  loseMain: boolean;
  skipTurn: boolean;
  /** Knocked out by overcasting until the end of this round. */
  outUntil: number | null;
  paralyzed: boolean;
  /** Spells that can't touch it again this fight. */
  immune: string[];
  /** A spirit's Favor: so much to hit and damage for the fight (6.2.8). */
  favor: number | null;
  /** Held by a spirit's Ensnare: it can't move (6.2.8). */
  snared: boolean;
  /** Vehicle spells (8g): the driver's Drive bonus, and a hexed engine stalled through a round. */
  driveBonus: number;
  stalledUntil: number | null;
  /** The strongest caster whose spells it bears, for Dispel's opposed check (6.1.3.5). */
  laidBy: { cast: number; int: number } | null;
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
  winner: Side | null;
}
