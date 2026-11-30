// What the player picks while making a Chrome Wastes operator (CWN 1.0.0), and the steps they
// fill in. Evaluated by evaluate.ts.
import type { Attribute } from '../../data/schemas/index.ts';
import type { Allocation } from '../../rules/cwn/creation.ts';

export type OperatorStep =
  | 'attributes'
  | 'background'
  | 'edges'
  | 'foci'
  | 'cyber'
  | 'programs'
  | 'free-skill'
  | 'gear'
  | 'drones'
  | 'vehicles'
  | 'identity';

export const OPERATOR_STEPS: readonly OperatorStep[] = [
  'attributes',
  'background',
  'edges',
  'foci',
  'cyber',
  'programs',
  'free-skill',
  'gear',
  'drones',
  'vehicles',
  'identity',
];

export type StepStatus =
  { state: 'incomplete' } | { state: 'ok' } | { state: 'error'; message: string };
export const OK: StepStatus = { state: 'ok' };
export const INCOMPLETE: StepStatus = { state: 'incomplete' };
export const fail = (message: string): StepStatus => ({ state: 'error', message });

/** 1.1.1: three-d6 rolls in order (with one score made 14), or the array placed by hand. */
export type AttributeChoice =
  | { kind: 'roll'; rolled: number[]; swap: Attribute | null }
  | { kind: 'array'; scores: Partial<Record<Attribute, number>> };

export type BackgroundTable = 'growth' | 'learning';

/** 1.3.1: two Learning picks, or three rolls split between Growth and Learning. */
export type BackgroundChoice =
  | { id: string; mode: 'pick'; picks: readonly number[] }
  | {
      id: string;
      mode: 'roll';
      rolls: readonly { table: BackgroundTable; index: number; allocation: Allocation | null }[];
    };

export interface GearChoice {
  /** Bought from the $500 (1.7.5). */
  bought: { kind: 'armor' | 'weapon' | 'gear' | 'deck'; id: string; quantity: number }[];
  /** The one item worth up to $1,000 (1.7.5). */
  freeItem: { kind: 'armor' | 'weapon' | 'gear' | 'deck'; id: string } | null;
}

/**
 * A drone bought at creation (1.7.5, 1.6.2): paid from the $500, as the one free item (its base
 * cost; fittings and guns come from the $500), or from Drone Pilot's gear budget.
 */
export interface DroneChoice {
  model: string;
  fittings: string[];
  weapons: string[];
  paidBy: 'cash' | 'free' | 'budget';
}

/** A vehicle bought at creation, paid as a drone is; budget means Ace Driver's or Roamer's. */
export interface VehicleChoice {
  model: string;
  fittings: string[];
  weapons: string[];
  paidBy: 'cash' | 'free' | 'budget';
}

export interface OperatorChoices {
  /** Made with magic on: opens the magic Edges and skills (Sam's call, Chrome Wastes magic). */
  magic: boolean;
  attributes: AttributeChoice | null;
  background: BackgroundChoice | null;
  /** Edge ids in the order picked: two, or three with the Underdog Rule (1.5.0, 1.5.1). */
  edges: string[];
  /** The attribute Prodigy makes 18. */
  prodigy: Attribute | null;
  /** Focus ids in the order picked; a repeat takes the focus to level 2 (1.6.0). */
  foci: string[];
  /** All Natural's attribute pick (1.6.1). */
  allNatural: Attribute | null;
  /**
   * The skill chosen for each pick that needs one: "Any Skill", "Any Combat", a choice of two, or a
   * replacement for a skill already level-1 (1.2.2). Keyed by slot; see the *Key helpers.
   */
  skillPicks: Record<string, string>;
  /** Wired's starting cyber (1.5.2), by id; Redundant Systems may repeat. */
  cyber: string[];
  /** Chrome syndromes taken with the new cyber (3.6.8.3). */
  syndromes: string[];
  /** The Hacker Edge's eight Verbs and Subjects (1.5.2, 4.3.2), by id. */
  programs: string[];
  /** The Spellcaster Edge's four starting spells (6.1.0, 6.1.3.1), by id. */
  spells: string[];
  /** The Graced Edge's arts bought with the first level's points (6.3.1), and Arcane Skill's skill. */
  arts: string[];
  artSkill: string | null;
  freeSkill: string | null;
  gear: GearChoice;
  drones: DroneChoice[];
  vehicles: VehicleChoice[];
  name: string;
  goal: string;
}

export const MAX_NAME = 60;
export const MAX_GOAL = 200;

export const bgFreeKey = 'bg-free';
export const bgKey = (n: number) => `bg-${n}`;
export const edgeKey = (edge: number, n: number) => `edge-${edge}-${n}`;
export const focusKey = (focus: number, n: number) => `focus-${focus}-${n}`;
export const grantKey = (n: number) => `grant-${n}`;

export function emptyOperatorChoices(): OperatorChoices {
  return {
    magic: false,
    attributes: null,
    background: null,
    edges: [],
    prodigy: null,
    foci: [],
    allNatural: null,
    skillPicks: {},
    cyber: [],
    syndromes: [],
    programs: [],
    spells: [],
    arts: [],
    artSkill: null,
    freeSkill: null,
    gear: { bought: [], freeItem: null },
    drones: [],
    vehicles: [],
    name: '',
    goal: '',
  };
}
