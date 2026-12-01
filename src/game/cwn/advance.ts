// Levelling an operator (vendor/cwn-srd/ 2.7.0, 2.7.1): experience and new levels with their hit
// points, skill points, and Focus and Edge picks; then spending the points on skills and attribute
// boosts, and taking the picks. Sam's calls in docs/rules-adaptation.md (Chrome Wastes: Advancement).
import type { Attribute } from '../../data/schemas/index.ts';
import type { BonusSkill, CwnData, Operator } from '../../data/schemas/cwn/index.ts';
import {
  boostProblem,
  EDGE_LEVEL,
  FOCUS_LEVELS,
  FOCUS_SKILL_POINTS,
  levelForXp,
  levelHp,
  MAX_LEVEL,
  MAX_SKILL,
  SKILL_COST,
  skillPointsPerLevel,
  skillRaiseProblem,
} from '../../rules/cwn/advancement.ts';
import type { Rng } from '../../rules/rng.ts';
import type { ChromeRules } from './evaluate.ts';
import { operatorSheet } from './sheet.ts';

export type Result = { ok: true; operator: Operator } | { ok: false; reason: string };
const no = (reason: string): Result => ({ ok: false, reason });
const without = (r: Record<string, number>, key: string) =>
  Object.fromEntries(Object.entries(r).filter(([k]) => k !== key));

/** 2.7.1: one level up: hit points rolled, skill points, and any Focus or Edge pick due. */
function levelUp(data: CwnData, rules: ChromeRules, o: Operator, rng: Rng): Operator {
  const level = o.level + 1;
  const con = operatorSheet(data, rules, o).modifiers.con;
  const maxHp = levelHp(rng, level, con, o.edges.includes('hard-to-kill'), o.maxHp);
  return {
    ...o,
    level,
    maxHp,
    hp: o.hp + maxHp - o.maxHp,
    skillPoints: o.skillPoints + skillPointsPerLevel(o.edges.includes('educated')),
    pendingFoci: o.pendingFoci + ((FOCUS_LEVELS as readonly number[]).includes(level) ? 1 : 0),
    pendingEdges: o.pendingEdges + (level === EDGE_LEVEL ? 1 : 0),
  };
}

/** Adds experience and takes every level it reaches (2.7.0), up to tenth. */
export function gainXp(
  data: CwnData,
  rules: ChromeRules,
  o: Operator,
  xp: number,
  rng: Rng,
): Operator {
  let out = { ...o, xp: o.xp + xp };
  while (out.level < MAX_LEVEL && levelForXp(out.xp) > out.level)
    out = levelUp(data, rules, out, rng);
  return out;
}

/** 2.7.1.4: buys the next level of a skill with saved points (and any credit toward it). */
export function raiseSkill(o: Operator, skill: string): Result {
  const to = (o.skills[skill] ?? -1) + 1;
  const problem = skillRaiseProblem(to, o.level);
  if (problem) return no(problem);
  const credit = o.skillCredit[skill] ?? 0;
  const cost = Math.max(0, (SKILL_COST[to] as number) - credit);
  if (cost > o.skillPoints) return no(`that costs ${cost} skill points`);
  const rest = without(o.skillCredit, skill);
  return {
    ok: true,
    operator: {
      ...o,
      skills: { ...o.skills, [skill]: to },
      skillPoints: o.skillPoints - cost,
      skillCredit: rest,
    },
  };
}

/** 2.7.1.5: buys a +1 to an attribute: the nth boost costs n points. */
export function boostAttribute(o: Operator, attr: Attribute): Result {
  const next = o.boosts + 1;
  const problem = boostProblem(next, o.level, o.underdog);
  if (problem) return no(problem);
  if (o.scores[attr] >= 18) return no('that score is already 18');
  if (next > o.skillPoints) return no(`that costs ${next} skill points`);
  return {
    ok: true,
    operator: {
      ...o,
      scores: { ...o.scores, [attr]: o.scores[attr] + 1 },
      boosts: next,
      skillPoints: o.skillPoints - next,
    },
  };
}

const COMBAT = ['punch', 'shoot', 'stab'];

/** The skills a bonus skill grant can go to: Cast and Summon only for a character made with magic on. */
export function grantChoices(data: CwnData, grant: BonusSkill, magic = false): string[] {
  const all = data.skills.filter((s) => magic || !s.magic).map((s) => s.id);
  if (grant.kind === 'skill') return [grant.skill];
  if (grant.kind === 'choice') return grant.skills;
  if (grant.kind === 'any-combat') return COMBAT;
  if (grant.kind === 'non-combat') return all.filter((s) => !COMBAT.includes(s));
  return all;
}

/**
 * 2.7.1.6: a bonus skill taken by advancing is three points toward it, raising it as far as they
 * go whatever the character level; the rest stays as credit toward it. A skill already at level-4
 * passes the points on to spend anywhere.
 */
function grantPoints(o: Operator, skill: string): Operator {
  let level = o.skills[skill] ?? -1;
  let points = FOCUS_SKILL_POINTS + (o.skillCredit[skill] ?? 0);
  if (level >= MAX_SKILL) return { ...o, skillPoints: o.skillPoints + FOCUS_SKILL_POINTS };
  while (level < MAX_SKILL && points >= (SKILL_COST[level + 1] as number)) {
    level += 1;
    points -= SKILL_COST[level] as number;
  }
  const credit = without(o.skillCredit, skill);
  return {
    ...o,
    // Three points always buy at least level-0.
    skills: { ...o.skills, [skill]: level },
    skillCredit: points > 0 && level < MAX_SKILL ? { ...credit, [skill]: points } : credit,
    skillPoints: o.skillPoints + (level >= MAX_SKILL ? points : 0),
  };
}

/** Applies the bonus skills of a new Focus or Edge, with the player's choice for open grants. */
function grants(
  data: CwnData,
  o: Operator,
  list: readonly BonusSkill[],
  pick: string | null,
): Result {
  let out = o;
  for (const g of list) {
    const choices = grantChoices(data, g, o.magic);
    const skill = choices.length === 1 ? (choices[0] as string) : pick;
    if (!skill || !choices.includes(skill)) return no('pick a skill for the bonus');
    out = grantPoints(out, skill);
  }
  return { ok: true, operator: out };
}

/** 2.7.1.6: takes a Focus level earned by levelling: a new Focus, or the second level of one. */
export function takeFocus(data: CwnData, o: Operator, id: string, pick: string | null): Result {
  if (o.pendingFoci < 1) return no('no Focus pick is due');
  const focus = data.foci.find((f) => f.id === id);
  if (!focus) return no('no such Focus');
  const had = o.foci.find((f) => f.id === id);
  if (had && (had.level >= 2 || focus.level2 === null)) return no('that Focus is maxed');
  if (had)
    return {
      ok: true,
      operator: {
        ...o,
        pendingFoci: o.pendingFoci - 1,
        foci: o.foci.map((f) => (f.id === id ? { ...f, level: 2 } : f)),
      },
    };
  const taken = { ...o, pendingFoci: o.pendingFoci - 1, foci: [...o.foci, { id, level: 1 }] };
  return grants(data, taken, focus.bonusSkills, pick);
}

/**
 * 2.7.1.6: takes the third Edge at fifth level, its benefits retroactive: Educated's extra point
 * for each level past the first, Hard to Kill's +2 hit points a level. Magic Edges are taken at
 * first level only (6.1.0, 6.2.0, 6.3.0). Its bonus skills count as three points each, like a Focus's (Sam's call).
 */
export function takeEdge(data: CwnData, o: Operator, id: string, pick: string | null): Result {
  if (o.pendingEdges < 1) return no('no Edge pick is due');
  const edge = data.edges.find((e) => e.id === id);
  if (!edge || edge.magic) return no('that Edge can’t be taken now');
  if (o.edges.includes(id) && !edge.repeatable) return no('they already have that Edge');
  if (o.edges.length >= 3) return no('three Edges at most');
  const extra = {
    educated: { skillPoints: o.level - 1, hp: 0 },
    'hard-to-kill': { skillPoints: 0, hp: 2 * o.level },
  }[id] ?? { skillPoints: 0, hp: 0 };
  let taken: Operator = {
    ...o,
    edges: [...o.edges, id],
    pendingEdges: o.pendingEdges - 1,
    skillPoints: o.skillPoints + extra.skillPoints,
    maxHp: o.maxHp + extra.hp,
    hp: o.hp + extra.hp,
  };
  const focus = edge.grantsFocus;
  if (focus && !taken.foci.some((f) => f.id === focus.id))
    taken = { ...taken, foci: [...taken.foci, { ...focus }] };
  return grants(data, taken, edge.bonusSkills, pick);
}
