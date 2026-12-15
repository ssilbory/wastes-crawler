// A Chrome Wastes Graced's arts (vendor/cwn-srd/ 6.3.0 to 6.3.2), with Sam's calls in
// docs/rules-adaptation.md (Chrome Wastes Graced): only the arts in data/content/chrome/
// magic-rules.json can be bought, they work as soon as they're bought, and when cyber leaves too
// few art points the player picks which arts go dark.
import type { Attribute } from '../../data/schemas/index.ts';
import type {
  CwnData,
  FittedMod,
  GracedArt,
  GracedArtRule,
  ModRules,
  Operator,
} from '../../data/schemas/cwn/index.ts';
import { artPointsEarned, cyberArtPenalty, skinOfSteel } from '../../rules/cwn/graced.ts';
import type { Result } from './advance.ts';
import { fail, OK, type OperatorChoices, type StepStatus } from './choices.ts';
import type { ChromeRules } from './evaluate.ts';
import { implantStrains } from './mod-effects.ts';

export const GRACED = 'graced';
export const ARCANE_SKILL = 'arcane-skill';
export const isGraced = (o: { edges: readonly string[] }) => o.edges.includes(GRACED);

type ArtHolder = Pick<Operator, 'level' | 'edges' | 'arts' | 'darkArts' | 'cyber'>;
const no = (reason: string): Result => ({ ok: false, reason });

/** The arts that can be bought: the SRD's, where the game has a use for them. */
export function buyableArts(data: CwnData, rules: ChromeRules): GracedArt[] {
  const played = new Set(rules.magic.arts.map((a) => a.id));
  return data['graced-arts'].filter((a) => played.has(a.id));
}

export const artCost = (data: CwnData, id: string): number =>
  data['graced-arts'].find((a) => a.id === id)?.cost ?? 0;
const costOf = (data: CwnData, ids: readonly string[]) =>
  ids.reduce((t, id) => t + artCost(data, id), 0);

/** 6.3.2: the art points the installed cyber takes away. */
export function cyberPenaltyOf(
  data: CwnData,
  cyber: readonly { id: string; mods?: readonly FittedMod[] | undefined }[],
  mods: ModRules,
): number {
  return cyberArtPenalty(implantStrains(data, mods, cyber));
}

export interface ArtState {
  /** Art points from the levels (6.3.1), what the cyber takes (6.3.2), and what that leaves. */
  earned: number;
  penalty: number;
  points: number;
  /** The cost of every art bought, dark or not. */
  spent: number;
  lit: string[];
  dark: string[];
  /** Arts the player hasn't let go dark but that don't fit: the newest go dark until picked. */
  forced: string[];
}

export function artState(data: CwnData, o: ArtHolder, mods: ModRules): ArtState {
  const earned = artPointsEarned(data['art-points'], o.level);
  const penalty = cyberPenaltyOf(data, o.cyber, mods);
  const points = earned - penalty;
  const lit = o.arts.filter((a) => !o.darkArts.includes(a));
  const forced: string[] = [];
  while (costOf(data, lit) > Math.max(0, points)) forced.unshift(lit.pop() as string);
  return {
    earned,
    penalty,
    points,
    spent: costOf(data, o.arts),
    lit,
    dark: o.arts.filter((a) => !lit.includes(a)),
    forced,
  };
}

/** The arts working now; none for anyone but the Graced. */
export const litArts = (data: CwnData, o: ArtHolder, mods: ModRules): string[] =>
  isGraced(o) ? artState(data, o, mods).lit : [];

/** Whether this art is at work for the operator. */
export const hasArt = (data: CwnData, o: Operator, id: string, mods: ModRules): boolean =>
  litArts(data, o, mods).includes(id);

/** Arcane Skill: +1 to checks of its skill (6.3.1.1). */
export const artSkillBonus = (data: CwnData, o: Operator, skill: string, mods: ModRules): number =>
  o.artSkill === skill && hasArt(data, o, ARCANE_SKILL, mods) ? 1 : 0;

/** Brazen Thews, Faultless Grace, and Inexhaustible Vigor: +1 to a modifier each. */
export function artBonuses(
  rules: ChromeRules,
  lit: readonly string[],
): Partial<Record<Attribute, number>> {
  const out: Partial<Record<Attribute, number>> = {};
  for (const r of rules.magic.arts) {
    if (r.attribute && lit.includes(r.id)) out[r.attribute] = (out[r.attribute] ?? 0) + 1;
  }
  return out;
}

export function mergeBonuses(
  a: Partial<Record<Attribute, number>>,
  b: Partial<Record<Attribute, number>>,
): Partial<Record<Attribute, number>> {
  const out = { ...a };
  for (const [k, v] of Object.entries(b) as [Attribute, number][]) out[k] = (out[k] ?? 0) + v;
  return out;
}

/** Skin of Steel's base AC and Trauma Target bonus, if lit. */
export function artDefense(
  lit: readonly string[],
  level: number,
): { baseAc: number | null; traumaTarget: number } {
  if (!lit.includes('skin-of-steel')) return { baseAc: null, traumaTarget: 0 };
  const skin = skinOfSteel(level);
  return { baseAc: skin.ac, traumaTarget: skin.traumaTarget };
}

/** The art this one upgrades, and that one's, and so on (Alacrity). */
function lineOf(rules: ChromeRules, id: string): string[] {
  const out: string[] = [];
  let at = rules.magic.arts.find((a) => a.id === id)?.upgradeOf;
  while (at !== undefined) {
    out.push(at);
    const up: string = at;
    at = rules.magic.arts.find((a) => a.id === up)?.upgradeOf;
  }
  return out;
}

/** Arcane Skill: a skill the game rolls, held at level-0 or better. */
export function artSkillProblem(
  rules: ChromeRules,
  skills: Readonly<Record<string, number>>,
  skill: string | null,
): string | null {
  if (skill === null) return 'pick a skill for Arcane Skill';
  if (!rules.magic.artSkills.includes(skill)) return `Arcane Skill can't take ${skill}`;
  return (skills[skill] ?? -1) < 0 ? `Arcane Skill needs ${skill} at level-0 or better` : null;
}

/** 6.3.1: buys an art with free points; Alacrity upgrades for the difference in cost. */
export function buyArt(
  data: CwnData,
  rules: ChromeRules,
  o: Operator,
  id: string,
  skill: string | null = null,
): Result {
  if (!isGraced(o)) return no(`${o.name} isn't Graced`);
  const rule = rules.magic.arts.find((a) => a.id === id) as GracedArtRule | undefined;
  if (!rule) return no("that art can't be bought");
  if (o.arts.includes(id)) return no(`${o.name} already has it`);
  if (o.arts.some((a) => lineOf(rules, a).includes(id))) return no(`${o.name} has a better one`);
  if (id === ARCANE_SKILL) {
    const problem = artSkillProblem(rules, o.skills, skill);
    if (problem) return no(problem);
  }
  const below = o.arts.find((a) => lineOf(rules, id).includes(a)) ?? null;
  const state = artState(data, o, rules.mods);
  const cost = artCost(data, id) - (below ? artCost(data, below) : 0);
  if (state.spent + cost > state.points)
    return no(
      `that costs ${cost} art points; ${o.name} has ${Math.max(0, state.points - state.spent)}`,
    );
  return {
    ok: true,
    operator: {
      ...o,
      arts: [...o.arts.filter((a) => a !== below), id],
      darkArts: o.darkArts.filter((a) => a !== below),
      artSkill: id === ARCANE_SKILL ? skill : o.artSkill,
    },
  };
}

/** Sam's call: the player picks which arts go dark while cyber leaves too few points. */
export function setDarkArts(
  data: CwnData,
  o: Operator,
  dark: readonly string[],
  mods: ModRules,
): Result {
  if (dark.some((a) => !o.arts.includes(a))) return no(`${o.name} doesn't have that art`);
  const lit = o.arts.filter((a) => !dark.includes(a));
  const points = Math.max(0, artState(data, o, mods).points);
  if (costOf(data, lit) > points)
    return no(`those arts need ${costOf(data, lit)} art points; ${o.name} has ${points}`);
  return { ok: true, operator: { ...o, darkArts: o.arts.filter((a) => dark.includes(a)) } };
}

/**
 * 6.3.1 at creation: the Graced buy arts with the first level's 2 points, less what Wired's cyber
 * takes (6.3.2), and may save the rest; no one else has arts.
 */
export function evaluateArts(
  data: CwnData,
  rules: ChromeRules,
  choices: Pick<OperatorChoices, 'edges' | 'arts' | 'artSkill'>,
  skills: Readonly<Record<string, number>>,
  cyber: readonly { id: string }[],
): StepStatus {
  if (!isGraced(choices)) {
    if (choices.arts.length > 0) return fail('only the Graced have arts');
    return choices.artSkill === null ? OK : fail('only the Graced have arts');
  }
  const buyable = new Set(buyableArts(data, rules).map((a) => a.id));
  const unknown = choices.arts.find((a) => !buyable.has(a));
  if (unknown) return fail(`${unknown} isn't an art the Graced can buy`);
  if (new Set(choices.arts).size !== choices.arts.length) return fail('each art once');
  if (choices.arts.some((a) => lineOf(rules, a).some((b) => choices.arts.includes(b))))
    return fail('one Alacrity art at most');
  const points = artPointsEarned(data['art-points'], 1) - cyberPenaltyOf(data, cyber, rules.mods);
  const cost = costOf(data, choices.arts);
  if (cost > points) return fail(`those arts cost ${cost} art points of ${Math.max(0, points)}`);
  if (!choices.arts.includes(ARCANE_SKILL))
    return choices.artSkill === null ? OK : fail('Arcane Skill isn’t bought');
  const problem = artSkillProblem(rules, skills, choices.artSkill);
  return problem ? fail(problem) : OK;
}
