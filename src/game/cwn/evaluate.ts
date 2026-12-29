// Chrome Wastes operator creation (vendor/cwn-srd/ 1.0.0): each step's status and the operator so far.
import type { Attribute } from '../../data/schemas/index.ts';
import type {
  CwnData,
  CyberRules,
  DroneRules,
  FightGrounds,
  FoeRoles,
  MagicRules,
  ModRules,
  OperatorItem,
  VehicleRules,
} from '../../data/schemas/cwn/index.ts';
import { evaluateCreationDrones, type CreationDrones } from './creation-drones.ts';
import { evaluateCreationVehicles, type CreationVehicles } from './creation-vehicles.ts';
import type { CwnScores } from '../../rules/cwn/core.ts';
import { addCreationSkill, type Skills } from '../../rules/cwn/creation.ts';
import { evaluateAttributes } from './attributes.ts';
import { evaluateBackground } from './background.ts';
import {
  fail,
  INCOMPLETE,
  MAX_GOAL,
  MAX_NAME,
  OK,
  OPERATOR_STEPS,
  type OperatorChoices,
  type OperatorStep,
  type StepStatus,
} from './choices.ts';
import { applyLowestModifier, cyberState, WIRED_BUDGET, type CyberState } from './cyber.ts';
import { CRANIAL_JACK, HACKER_PICKS } from '../../rules/cwn/hacking.ts';
import { evaluateEdgesAndFoci, finalModifiers, type HeldFocus } from './edges-foci.ts';
import { bestArmor, evaluateGear } from './gear.ts';
import { operatorNumbers, type OperatorNumbers } from './numbers.ts';
import { pickableSkills, type Asks } from './skill-picks.ts';
import { evaluateSpells } from './magic.ts';
import { artBonuses, artDefense, evaluateArts, mergeBonuses } from './graced.ts';
import { raceCyber, racePrice, raceRangedAc } from './race.ts';

export interface OperatorEvaluation {
  steps: Record<OperatorStep, StepStatus>;
  complete: boolean;
  /** Scores after background bonuses and Prodigy: what is saved. */
  baseScores: CwnScores | null;
  /** The scores on the sheet, with cyber that sets attributes. */
  scores: CwnScores | null;
  /** What the cyber comes to, once the scores are known. */
  cyber: CyberState | null;
  modifiers: Record<Attribute, number> | null;
  modifierBonuses: Partial<Record<Attribute, number>>;
  /** Skills before the free skill, for the free-skill picker. */
  skillsBeforeFree: Skills;
  skills: Skills;
  foci: HeldFocus[];
  focusSlots: number;
  underdogAllowed: boolean;
  inventory: OperatorItem[];
  cash: number;
  worn: string | null;
  /** Sheet numbers once the scores are known. */
  numbers: OperatorNumbers | null;
  /** Every skill pick the steps ask for, by key, with its options. */
  asks: Asks;
  /** The drones bought, and what they cost. */
  drones: CreationDrones;
  vehicles: CreationVehicles;
}

/** 1.7.4: any skill, gained at level-0, or level-1 if it is already level-0. */
function evaluateFreeSkill(
  data: CwnData,
  skills: Skills,
  pick: string | null,
): { status: StepStatus; skills: Skills } {
  if (pick === null) return { status: INCOMPLETE, skills };
  if (!pickableSkills(data).includes(pick))
    return { status: fail(`${pick} isn't a pickable skill`), skills };
  const next = addCreationSkill(skills, pick);
  if (next === 'already-level-1') return { status: fail(`${pick} is already level-1`), skills };
  return { status: OK, skills: next };
}

/** 1.5.2 Wired: up to $200,000 of new cyber; only Wired operators start with any. */
function evaluateCyber(
  data: CwnData,
  chrome: ChromeRules,
  choices: OperatorChoices,
  scores: CwnScores | null,
): { status: StepStatus; state: CyberState | null } {
  const rules: CyberRules = chrome.cyber;
  const bg = choices.background?.id ?? null;
  const chosen = choices.cyber.length > 0 || choices.syndromes.length > 0;
  if (chosen && !choices.edges.includes('wired')) {
    return { status: fail('only the Wired Edge starts with cyber'), state: null };
  }
  if (!scores) return { status: chosen ? INCOMPLETE : OK, state: null };
  const installed = startingCyber(choices).map((id) => ({ id, complication: null }));
  const state = cyberState(
    data,
    rules,
    installed,
    choices.syndromes,
    scores,
    raceCyber(chrome, bg),
  );
  const [problem] = state.problems;
  if (problem) return { status: fail(problem), state };
  const cost = wiredCyberCost(data, chrome, choices);
  if (cost > WIRED_BUDGET) {
    return {
      status: fail(`that cyber costs $${cost}, more than Wired's $${WIRED_BUDGET}`),
      state,
    };
  }
  return { status: OK, state };
}

/** CWN SRD 1.5.2 and rules-adaptation 8f1: price Wired picks, excluding Hacker's automatic jack. */
export function wiredCyberCost(
  data: CwnData,
  chrome: ChromeRules,
  choices: OperatorChoices,
  addedCost = 0,
): number {
  const listCost = choices.cyber.reduce(
    (total, id) => total + (data.cyberware.find((system) => system.id === id)?.cost ?? 0),
    addedCost,
  );
  return racePrice(chrome, choices.background?.id ?? null, listCost);
}

/**
 * 1.5.2 Hacker: eight Verbs or Subjects, any mix, no repeats (with a scrap deck and a Cranial
 * Jack, given at the end); no one else starts with programs.
 */
export function evaluatePrograms(data: CwnData, choices: OperatorChoices): StepStatus {
  const hacker = choices.edges.includes('hacker');
  if (!hacker)
    return choices.programs.length > 0 ? fail('only the Hacker Edge starts with programs') : OK;
  const known = new Set([...data['program-verbs'], ...data['program-subjects']].map((p) => p.id));
  const unknown = choices.programs.find((p) => !known.has(p));
  if (unknown) return fail(`unknown program ${unknown}`);
  if (new Set(choices.programs).size !== choices.programs.length) return fail('each program once');
  if (choices.programs.length > HACKER_PICKS) return fail(`${HACKER_PICKS} programs at most`);
  return choices.programs.length === HACKER_PICKS ? OK : INCOMPLETE;
}

/** The cyber an operator starts with: Wired's picks, and the Hacker Edge's Cranial Jack. */
export function startingCyber(choices: OperatorChoices): string[] {
  return choices.edges.includes('hacker') && !choices.cyber.includes(CRANIAL_JACK)
    ? [...choices.cyber, CRANIAL_JACK]
    : choices.cyber;
}

/** The first step status that isn't ok, else ok. */
function firstProblem(...statuses: StepStatus[]): StepStatus {
  return statuses.find((s) => s.state === 'error') ?? statuses.find((s) => s.state !== 'ok') ?? OK;
}

function evaluateIdentity(name: string, goal: string): StepStatus {
  if (name.trim() === '') return INCOMPLETE;
  if (name.length > MAX_NAME) return fail(`a name is at most ${MAX_NAME} characters`);
  if (goal.length > MAX_GOAL) return fail(`a goal is at most ${MAX_GOAL} characters`);
  return OK;
}

/** The authored Chrome Wastes rules creation reads. */
export interface ChromeRules {
  cyber: CyberRules;
  drones: DroneRules;
  vehicles: VehicleRules;
  magic: MagicRules;
  mods: ModRules;
  /** The cover on the ground of a fight on foot. */
  grounds: FightGrounds;
  /** How foes fight on foot. */
  roles: FoeRoles;
}

export function evaluateOperator(
  data: CwnData,
  rules: ChromeRules,
  choices: OperatorChoices,
  issued?: string,
): OperatorEvaluation {
  const attributes = evaluateAttributes(choices.attributes);
  const background = evaluateBackground(
    data,
    choices.background,
    attributes.scores,
    choices.skillPicks,
    choices.magic,
    rules.magic.races,
  );
  const picks = evaluateEdgesAndFoci(data, choices, background.skills, background.scores);
  const cyber = evaluateCyber(data, rules, choices, picks.scores);
  const scores = cyber.state?.scores ?? picks.scores;
  // The Graced's arts work at once (Sam's call), on the sheet from the start.
  const arts = choices.edges.includes('graced') ? choices.arts : [];
  const bonuses = mergeBonuses(picks.modifierBonuses, artBonuses(rules, arts));
  const modifiers = scores
    ? applyLowestModifier(
        finalModifiers(scores, bonuses),
        scores,
        cyber.state?.lowestModifier ?? null,
      )
    : null;
  const skin = artDefense(arts, 1);
  const free = evaluateFreeSkill(data, picks.skills, choices.freeSkill);
  const drones = evaluateCreationDrones(data, rules.drones, choices.drones, picks.held);
  const vehicles = evaluateCreationVehicles(
    data,
    rules.vehicles,
    choices.vehicles,
    picks.held,
    drones.free,
  );
  const spent = { cash: drones.cash + vehicles.cash, free: drones.free || vehicles.free };
  const gear = evaluateGear(data, choices.gear, spent, issued);
  const worn = bestArmor(data, gear.inventory);
  const steps: Record<OperatorStep, StepStatus> = {
    attributes: attributes.status,
    background: background.status,
    // The Spellcaster's starting spells are picked with the Edge (6.1.0).
    // and the Graced's arts too (6.3.1).
    edges:
      picks.edges.state !== 'ok'
        ? picks.edges
        : firstProblem(
            evaluateSpells(data, rules, choices),
            evaluateArts(
              data,
              rules,
              choices,
              free.skills,
              startingCyber(choices).map((id) => ({ id })),
            ),
          ),
    foci: picks.foci,
    cyber: cyber.status,
    programs: evaluatePrograms(data, choices),
    'free-skill': free.status,
    gear: gear.status,
    drones: drones.status,
    vehicles: vehicles.status,
    identity: evaluateIdentity(choices.name, choices.goal),
  };
  return {
    steps,
    complete: OPERATOR_STEPS.every((s) => steps[s].state === 'ok'),
    baseScores: picks.scores,
    scores,
    cyber: cyber.state,
    modifiers,
    modifierBonuses: picks.modifierBonuses,
    skillsBeforeFree: picks.skills,
    skills: free.skills,
    foci: picks.held,
    focusSlots: picks.focusSlots,
    underdogAllowed: picks.underdogAllowed,
    inventory: gear.inventory,
    cash: gear.cash,
    worn,
    asks: { ...background.asks, ...picks.asks },
    drones,
    vehicles,
    numbers: modifiers
      ? operatorNumbers(data, {
          rangedAcBonus: raceRangedAc(rules, choices.background?.id ?? null),
          level: 1,
          modifiers,
          edges: choices.edges,
          foci: picks.held,
          worn,
          cyber: {
            baseAc: Math.max(cyber.state?.baseAc ?? 0, skin.baseAc ?? 0) || null,
            traumaTarget: (cyber.state?.traumaTarget ?? 0) + skin.traumaTarget,
          },
        })
      : null,
  };
}
