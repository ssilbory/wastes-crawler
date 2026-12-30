// Turns finished choices into a saved operator: vendor/cwn-srd/ 1.7.1 rolls the hit points.
import {
  OPERATOR_SCHEMA_VERSION,
  OperatorSchema,
  type CwnData,
  type Cyberdeck,
  type Operator,
} from '../../data/schemas/cwn/index.ts';
import { memoryStick } from '../../data/memory-stick.ts';
import { SCRAP_DECK } from '../../rules/cwn/hacking.ts';
import { cwnFirstLevelHp } from '../../rules/cwn/operator.ts';
import { preparedLimit } from '../../rules/cwn/magic.ts';
import type { Rng } from '../../rules/rng.ts';
import { adjustedMaxHp } from './cyber.ts';
import { OPERATOR_STEPS, type OperatorChoices, type OperatorStep } from './choices.ts';
import type { DroneStats } from './drones.ts';
import type { VehicleStats } from './vehicles.ts';
import { evaluateOperator, startingCyber, type ChromeRules } from './evaluate.ts';

/** The new operator, or the first unfinished or invalid step. */
/**
 * 1.5.2 Hacker: a scrap deck in hand and in use, and the eight programs loaded into it (as many
 * as its Memory holds). Everyone else starts with no deck or programs.
 */
function hackerKit(data: CwnData, choices: OperatorChoices, inventory: Operator['inventory']) {
  if (!choices.edges.includes('hacker')) return { inventory, deck: null, programs: [], loaded: [] };
  const verbs = new Set(data['program-verbs'].map((v) => v.id));
  const memory = (data.cyberdecks.find((d) => d.id === SCRAP_DECK) as Cyberdeck).memory;
  return {
    inventory: [
      ...inventory,
      { kind: 'deck' as const, id: SCRAP_DECK, quantity: 1 },
      { kind: 'gear' as const, id: memoryStick.id, quantity: 1 },
    ],
    deck: SCRAP_DECK,
    programs: choices.programs.map((id) => ({
      id,
      kind: verbs.has(id) ? ('verb' as const) : ('subject' as const),
      from: 'hacker' as const,
    })),
    loaded: choices.programs.slice(0, memory),
  };
}

export function createOperator(
  data: CwnData,
  rules: ChromeRules,
  choices: OperatorChoices,
  id: string,
  rng: Rng,
  /** A ready-made starter's own weapon (gear.ts). */
  issued?: string,
): { operator: Operator } | { error: string } {
  const e = evaluateOperator(data, rules, choices, issued);
  if (!e.complete || !e.baseScores || !e.modifiers || !e.cyber || !choices.background) {
    // A complete evaluation always has scores and a background, so some step is unfinished here.
    const step = OPERATOR_STEPS.find((s) => e.steps[s].state !== 'ok') as OperatorStep;
    const status = e.steps[step];
    return {
      error: status.state === 'error' ? `${step}: ${status.message}` : `${step} isn't done`,
    };
  }
  const rolled = cwnFirstLevelHp(rng, e.modifiers.con, choices.edges.includes('hard-to-kill'));
  const maxHp = adjustedMaxHp(rolled, e.cyber.maxHpPercent);
  const operator: Operator = {
    version: OPERATOR_SCHEMA_VERSION,
    id,
    name: choices.name.trim(),
    goal: choices.goal.trim(),
    level: 1,
    xp: 0,
    scores: e.baseScores,
    modifierBonuses: e.modifierBonuses,
    underdog: choices.edges.length === 3,
    magic: choices.magic,
    // A new mage prepares as many of their four as they can (6.1.3.1); they change them later.
    spells: [...choices.spells],
    prepared: choices.spells.slice(0, preparedLimit(1, e.skills.cast ?? 0)),
    designs: [],
    arts: [...choices.arts],
    artSkill: choices.artSkill,
    darkArts: [],
    background: choices.background.id,
    skills: { ...e.skills },
    edges: [...choices.edges],
    prodigy: choices.edges.includes('prodigy') ? choices.prodigy : null,
    foci: e.foci.map((f) => ({ ...f })),
    cyber: startingCyber(choices).map((c) => ({ id: c, complication: null })),
    syndromes: [...choices.syndromes],
    alienation: e.cyber.alienation,
    maxHp,
    hp: maxHp,
    worn: e.worn,
    cash: e.cash,
    onStick: [],
    ...hackerKit(data, choices, e.inventory),
    skillPoints: 0,
    skillCredit: {},
    boosts: 0,
    pendingFoci: 0,
    pendingEdges: 0,
    drones: choices.drones.map((d, i) => ({
      model: d.model,
      fittings: [...d.fittings],
      weapons: [...d.weapons],
      hp: (e.drones.stats[i] as DroneStats).hp,
      focusGear: d.paidBy === 'budget',
    })),
    vehicles: choices.vehicles.map((v, i) => ({
      model: v.model,
      fittings: [...v.fittings],
      weapons: [...v.weapons],
      hp: (e.vehicles.stats[i] as VehicleStats).hp,
      focusGear: v.paidBy === 'budget',
    })),
  };
  return { operator: OperatorSchema.parse(operator) };
}
