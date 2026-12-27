// What casters and summoners bring to a Chrome Wastes fight, and the spells on a combatant
// (vendor/cwn-srd/ 6.1.0 and 6.2.0).
import type {
  Overcast,
  SpellRule,
  SpiritDesign,
  SpiritForm,
} from '../../../data/schemas/cwn/index.ts';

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
