// Battle state for the combat engine. The engine mutates a Battle it owns; callers get it back
// from runBattle or step through it round by round.
import type { Report } from './reports.ts';
import type { Dice, Hardcore } from '../../data/schemas/index.ts';
import type { Rng } from '../../rules/rng.ts';
import type { GameData } from '../character/context.ts';
import type { Combatant, SideId } from './types.ts';

export type Action =
  | { kind: 'attack'; attack: number; target: string; smite?: true }
  | { kind: 'cast'; magic: string; target?: string; row?: number; strain?: boolean }
  | { kind: 'breath'; row: number }
  /** A charming gaze at one foe (Phase 19: Charm and possession). */
  | { kind: 'gaze'; target: string }
  /** Creature specials (Phase 19): webs cast at a foe, and a creature healing itself. */
  | { kind: 'web'; target: string }
  | { kind: 'self-heal' }
  | { kind: 'total-defense' }
  | { kind: 'stabilize'; target: string }
  /** Into an empty slot, or trading places with the ally in it (docs/rules-adaptation.md, Swapping). */
  | { kind: 'move'; row: number; column: number }
  /** Hold the turn until right after the named combatant's (Holding); see holdTurn. */
  | { kind: 'hold'; after: string }
  | { kind: 'gear'; item: number; location: 'readied' | 'stowed' }
  /** Drink a readied potion, or give it to an ally in touch (docs/rules-adaptation.md, Potions). */
  | { kind: 'potion'; item: number; target: string }
  /** Use a readied scroll, wand, or staff's spell at a target or row (Scrolls; Devices). */
  | { kind: 'invoke'; item: number; spell: string; target?: string; row?: number }
  /** Spend the Main Action trying to throw off the Torment of Tumefaction. */
  | { kind: 'shake-off' }
  /** Spend the Main Action taking form again out of Wind Walking's mist. */
  | { kind: 'end-mist' }
  /** Change Form into a Skinshifter's form by index, or back to their own shape (1.5.15). */
  | { kind: 'shift'; form: number | null }
  /** Bind Companion on a beast among the foes, or Howl of Distant Summons (1.5.4). */
  | { kind: 'bind'; target: string }
  | { kind: 'howl' }
  | { kind: 'wait' };

export type Outcome = 'party' | 'enemy' | 'draw';

/**
 * One weapon blow, for the fight screen's floating numbers and flashes (docs/presentation-plan.md,
 * V3): a hit and its damage, a miss with or without Shock, or a blow turned aside by a shield, a
 * ward, or luck. Kept only when the battle keeps a log.
 */
export interface BattleEvent {
  kind: 'hit' | 'shock' | 'miss' | 'turned';
  actor: string;
  target: string;
  amount: number;
}

/**
 * How a side stands: the party's two rows of four (docs/rules-adaptation.md, Formation rules), or
 * monster rows of up to eight, which advance when the front row empties.
 */
export type Layout = 'formation' | 'rows';

export interface Battle {
  data: GameData;
  rng: Rng;
  round: number;
  combatants: Combatant[];
  layout: Record<SideId, Layout>;
  /** Names used in the log, such as "the party" or "the enemy". */
  sideNames: Record<SideId, string>;
  partyFirst: boolean;
  /** Ids still to act this round, in turn order. */
  queue: string[];
  /** Those who have held their turn this round (docs/rules-adaptation.md, Holding). */
  heldThisRound: Set<string>;
  /** The combatant whose turn has started and awaits a command, if any. */
  turnBegun: string | null;
  /** Monster rows (`side:group`) that have taken their first loss and rolled for it. */
  rowsChecked: Set<string>;
  /** Sides that have rolled Morale for losing half their number. */
  halfChecked: Set<SideId>;
  /**
   * Phase 19: the boss of a boss fight, by combatant id, and the sides with someone who can talk
   * to animals, to whom beasts can surrender.
   */
  boss: string | null;
  talksToBeasts: Record<SideId, boolean>;
  /** Each side's starting number of combatants. */
  startCount: Record<SideId, number>;
  stabilizedThisRound: Set<string>;
  /** The party fights without light; those who don't see in the dark take -4 to hit. */
  dark: boolean;
  /** The fight is underground, where Deluge of Hell can't be cast. */
  indoors: boolean;
  /**
   * Elemental Vallation's walls (Phase 18b): each burns, once, every foe of `side` that crosses
   * it to strike in melee; and Fury of the Elements, wandering the foe's rows.
   */
  walls: { side: SideId; damage: Dice; bonus: number; crossed: string[] }[];
  fury: { side: SideId; row: number; damage: Dice; roundsLeft: number } | null;
  /** Everlasting (Phase 18c): no one on `side` drops below 1 HP through `until`; then the caster. */
  everlasting: { side: SideId; caster: string; until: number } | null;
  /** The Verdant Vallation (Phase 18d): vines `side` must cut through, `hp` left, to strike in melee. */
  vines: { side: SideId; hp: number } | null;
  /** The party escaped behind the Invincible Citadel (Phase 18d): the fight broke off. */
  escaped: boolean;
  /** The player is done healing the wounded after the fight (Sam's call). */
  mended: boolean;
  /** The world's hardcore options (docs/rules-adaptation.md, Hardcore options). */
  hardcore: Hardcore;
  /** With harsh healing, those already healed once since the fight ended. */
  healedAfter: Set<string>;
  log: string[] | null;
  /** For each log line, the side whose turn it came in; null between turns. Kept with the log. */
  logSides: (SideId | null)[] | null;
  /** The side whose turn is being played, or null between turns. */
  acting: SideId | null;
  events: BattleEvent[] | null;
  reports: Report[] | null;
  outcome: Outcome | null;
}

/** Chooses an action for a combatant on its turn. */
export type Controller = (battle: Battle, actor: Combatant) => Action;
