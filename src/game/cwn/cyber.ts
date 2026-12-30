// An operator's cyber (vendor/cwn-srd/ 3.6.7, 3.6.8) and the Wired Edge's starting cyber (1.5.2):
// what the installed systems do to the sheet, and whether a set of them can be installed.
import type { Attribute } from '../../data/schemas/index.ts';
import type {
  CwnData,
  Cyberware,
  CyberEffect,
  CyberRules,
  FittedMod,
  ModRules,
} from '../../data/schemas/cwn/index.ts';
import type { CwnScores } from '../../rules/cwn/core.ts';
import {
  alienationFor,
  alienationMaximum,
  cyberScore,
  effectiveStrain,
  strainAllowance,
} from '../../rules/cwn/cyber.ts';
import { cyberMods, stopped } from './mod-effects.ts';

/** 1.5.2 Wired: up to $200,000 of cyber at creation, installed and maintained for free. */
export const WIRED_BUDGET = 200_000;

export interface InstalledCyber {
  id: string;
  /** A 3.6.1.1 complication's id, from a surgery that went partly wrong. */
  complication: string | null;
  /** Mods fitted to it (3.6.6). */
  mods?: readonly FittedMod[] | undefined;
}

export interface CyberState {
  /** Scores with the attribute-setting systems applied. */
  scores: CwnScores;
  /** Permanent System Strain from cyber and syndromes, after Infrastructure Baseline. */
  strain: number;
  /** The most System Strain the operator can hold: Constitution, or a Full Body Conversion's 20. */
  strainMax: number;
  /** Permanent Alienation from the installed cyber (3.6.8.1). */
  alienation: number;
  alienationMax: number;
  /** The best base AC a system grants (Dermal Armor), else null. */
  baseAc: number | null;
  traumaTarget: number;
  ignoresFirstShock: boolean;
  blocksGunfire: boolean;
  /** Fearless: the percentage maximum HP changes by. */
  maxHpPercent: number;
  /** Stressed: the change to the lowest modifier and its floor, if any. */
  lowestModifier: { change: number; floor: number } | null;
  cost: number;
  problems: string[];
}

const effectOf = (rules: CyberRules, id: string): CyberEffect | undefined =>
  rules.systems.find((s) => s.id === id);

/** What a set of installed systems and chrome syndromes comes to, and what's wrong with it. */
export function cyberState(
  data: CwnData,
  rules: CyberRules,
  installed: readonly InstalledCyber[],
  syndromes: readonly string[],
  base: CwnScores,
  /** A race's extra Strain for each system, and its change to the maximum (8f1). */
  race: { strain: number; strainMax: number } = { strain: 0, strainMax: 0 },
  /** The gear mod rules, for systems' mods (3.6.6); none at operator creation. */
  modRules: ModRules | null = null,
): CyberState {
  const problems: string[] = [];
  const ids = installed.map((c) => c.id);
  const scores = { ...base };
  let rawStrain = 0;
  let alienation = 0;
  let cost = 0;
  let baseAc: number | null = null;
  let traumaTarget = 0;
  let ignoresFirstShock = false;
  let blocksGunfire = false;
  let strainMax = base.con + race.strainMax;
  let allowance = 0;

  const seen = new Map<string, number>();
  for (const c of installed) {
    const system = data.cyberware.find((s) => s.id === c.id);
    if (!system) {
      problems.push(`unknown cyber ${c.id}`);
      continue;
    }
    const effect = effectOf(rules, c.id);
    const copies = seen.get(c.id) ?? 0;
    seen.set(c.id, copies + 1);
    if (copies > 0 && effect?.repeatStrain === undefined) {
      problems.push(`${system.name} can only be installed once`);
    }
    const halved = (effect?.halvedBy ?? []).some((h) => ids.includes(h));
    const mods = cyberMods(modRules, c.mods);
    const modded = (f: (r: (typeof mods)[number]) => number | undefined) =>
      mods.reduce((n, r) => n + (f(r) ?? 0), 0);
    const strain =
      Math.max(0, effectiveStrain(system.strain, halved) + modded((r) => r.strain)) +
      copies * (effect?.repeatStrain ?? 0) +
      (c.complication === 'inefficient' ? 0.5 : 0) +
      (c.complication === 'uncooperative' &&
      installed.some(
        (o) => o !== c && data.cyberware.find((s) => s.id === o.id)?.type === system.type,
      )
        ? 1
        : 0);
    rawStrain += strain + race.strain;
    alienation += alienationFor(strain, system.type === 'nerve');
    cost += system.cost;
    // 2.8.3: a mod a week unkept stops the system; it still holds its Strain.
    if (stopped(c.mods)) continue;
    if (effect?.baseAc !== undefined)
      baseAc = Math.max(baseAc ?? 0, effect.baseAc + modded((r) => r.baseAc));
    traumaTarget += effect?.traumaTarget ?? 0;
    ignoresFirstShock ||= effect?.ignoresFirstShock === true;
    blocksGunfire ||= effect?.blocksGunfire === true;
    if (effect?.strainCapacity !== undefined)
      strainMax = Math.max(strainMax, effect.strainCapacity + race.strainMax);
    if (effect?.strainAllowance !== undefined) {
      allowance = Math.max(allowance, strainAllowance(base.con, effect.strainAllowance));
    }
    if (effect?.attribute) {
      const a: Attribute = effect.attribute.attribute;
      scores[a] = cyberScore(scores[a], effect.attribute.to);
    }
  }

  // Requirements are checked once every system and score is in place. Unknown systems were
  // reported above and have no requirements, so every id here names a system.
  for (const c of new Set(ids)) {
    const req = effectOf(rules, c)?.requires;
    if (!req) continue;
    const met =
      (req.anyOf ?? []).some((r) => ids.includes(r)) ||
      (req.type !== undefined &&
        ids.some((o) => o !== c && data.cyberware.find((s) => s.id === o)?.type === req.type)) ||
      (req.score !== undefined && scores[req.score.attribute] >= req.score.min);
    if (!met)
      problems.push(
        `${(data.cyberware.find((s) => s.id === c) as Cyberware).name} needs another system first`,
      );
  }

  const bonuses: number[] = [];
  let maxHpPercent = 0;
  let syndromeStrain = 0;
  let lowestModifier: CyberState['lowestModifier'] = null;
  syndromes.forEach((id, i) => {
    const syndrome = data['chrome-syndromes'].find((s) => s.id === id);
    if (!syndrome) return problems.push(`unknown chrome syndrome ${id}`);
    if (syndromes.indexOf(id) < i) return problems.push(`${syndrome.name} can only be taken once`);
    bonuses.push(syndrome.maxBonus);
    const effect = rules.syndromes.find((s) => s.id === id);
    maxHpPercent += effect?.maxHpPercent ?? 0;
    syndromeStrain += effect?.permanentStrain ?? 0;
    lowestModifier = effect?.lowestModifier ?? lowestModifier;
  });
  if (syndromes.length > 0 && installed.length === 0) {
    problems.push('chrome syndromes come with new cyber');
  }

  const strain = Math.max(0, rawStrain - allowance) + syndromeStrain;
  const alienationMax = alienationMaximum(scores.wis, bonuses);
  if (strain > strainMax)
    problems.push(`${strain} System Strain is more than the ${strainMax} allowed`);
  if (alienation > alienationMax) {
    problems.push(
      `${alienation} Alienation is more than the ${alienationMax} allowed; take a chrome syndrome`,
    );
  }
  return {
    scores,
    strain,
    strainMax,
    alienation,
    alienationMax,
    baseAc,
    traumaTarget,
    ignoresFirstShock,
    blocksGunfire,
    maxHpPercent,
    lowestModifier,
    cost,
    problems,
  };
}

/** Stressed: the lowest attribute's modifier is lowered, to a floor; ties go to the first. */
export function applyLowestModifier(
  modifiers: Record<Attribute, number>,
  scores: CwnScores,
  rule: { change: number; floor: number } | null,
): Record<Attribute, number> {
  if (!rule) return modifiers;
  const attrs = Object.keys(scores) as Attribute[];
  const lowest = attrs.reduce((a, b) => (scores[b] < scores[a] ? b : a));
  return { ...modifiers, [lowest]: Math.max(rule.floor, modifiers[lowest] + rule.change) };
}

/** Fearless: maximum HP decreased by a percentage, the decrease rounded down; never below 1. */
export function adjustedMaxHp(hp: number, percent: number): number {
  return Math.max(1, hp - Math.floor((hp * -percent) / 100));
}
