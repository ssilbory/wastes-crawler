// vendor/cwn-srd/ 1.3.1 Background Skills and 1.3.3 Background List.
import type { BackgroundEntry, CwnData, Race } from '../../data/schemas/cwn/index.ts';
import type { CwnScores } from '../../rules/cwn/core.ts';
import {
  attributeBonusProblem,
  CWN_ATTRIBUTES,
  type Allocation,
  type Skills,
} from '../../rules/cwn/creation.ts';
import type { Rng } from '../../rules/rng.ts';
import {
  bgFreeKey,
  bgKey,
  fail,
  INCOMPLETE,
  OK,
  type BackgroundChoice,
  type BackgroundTable,
  type StepStatus,
} from './choices.ts';
import { applyGrant, type Asks } from './skill-picks.ts';

export const BACKGROUND_PICKS = 2;
export const BACKGROUND_ROLLS = 3;

/** 1.3.1: three rolls split between the d6 Growth and d8 Learning tables as the player chooses. */
export function rollBackground(
  rng: Rng,
  tables: readonly BackgroundTable[],
): { table: BackgroundTable; index: number; allocation: null }[] {
  if (tables.length !== BACKGROUND_ROLLS) throw new Error(`expected ${BACKGROUND_ROLLS} rolls`);
  return tables.map((table) => ({
    table,
    index: rng.int(1, table === 'growth' ? 6 : 8) - 1,
    allocation: null,
  }));
}

export interface BackgroundOutcome {
  status: StepStatus;
  skills: Skills;
  /** Scores after Growth bonuses; the base scores when there are none. */
  scores: CwnScores | null;
  /** The skill picks this background asks for. */
  asks: Asks;
}

/** The background's entries in the order they apply, with each one's skill-pick key. */
function entries(choice: BackgroundChoice, growth: BackgroundEntry[], learning: BackgroundEntry[]) {
  if (choice.mode === 'pick') {
    return choice.picks.map((index, n) => ({
      entry: learning[index],
      key: bgKey(n),
      allocation: null,
    }));
  }
  return choice.rolls.map((r, n) => ({
    entry: (r.table === 'growth' ? growth : learning)[r.index],
    key: bgKey(n),
    allocation: r.allocation,
  }));
}

export function evaluateBackground(
  data: CwnData,
  choice: BackgroundChoice | null,
  base: CwnScores | null,
  picks: Readonly<Record<string, string>>,
  /** Made with magic on: Any Skill rolls may land on Cast or Summon, and races are open. */
  magic = false,
  /** The races, each a background for characters made with magic (Sam's call, 8f1). */
  races: readonly Race[] = [],
): BackgroundOutcome {
  const asks: Asks = {};
  if (!choice) return { status: INCOMPLETE, skills: {}, scores: base, asks };
  const race = races.find((r) => r.id === choice.id);
  if (race && !magic) {
    return {
      status: fail('races need a character made with magic'),
      skills: {},
      scores: base,
      asks,
    };
  }
  const bg = data.backgrounds.find((b) => b.id === choice.id) ?? race;
  if (!bg) {
    return { status: fail(`unknown background ${choice.id}`), skills: {}, scores: base, asks };
  }
  const done = (status: StepStatus, skills: Skills, scores: CwnScores | null) => ({
    status,
    skills,
    scores,
    asks,
  });

  const free = applyGrant(data, {}, bg.freeSkill, picks[bgFreeKey], (o) => {
    asks[bgFreeKey] = o;
  });
  if ('error' in free) return done(free.error, {}, base);
  let skills = free.skills;
  let scores = base;
  const list = entries(choice, bg.growth, bg.learning);
  const needed = choice.mode === 'pick' ? BACKGROUND_PICKS : BACKGROUND_ROLLS;
  if (list.length > needed) return done(fail(`expected ${needed} entries`), skills, scores);

  for (const { entry, key, allocation } of list) {
    if (!entry) return done(fail('no such background table entry'), skills, scores);
    if (entry.kind === 'attribute') {
      if (!scores) return done(INCOMPLETE, skills, scores);
      if (!allocation) return done(INCOMPLETE, skills, scores);
      const problem = attributeBonusProblem(scores, entry.amount, entry.pool, allocation);
      if (problem) return done(fail(`attribute bonus: ${problem}`), skills, scores);
      scores = addAllocation(scores, allocation);
      continue;
    }
    if (choice.mode === 'pick' && entry.kind === 'any-skill') {
      return done(fail('"Any Skill" can only be rolled, not picked'), skills, scores);
    }
    const gained = applyGrant(
      data,
      skills,
      entry,
      picks[key],
      (o) => {
        asks[key] = o;
      },
      magic,
    );
    if ('error' in gained) return done(gained.error, skills, scores);
    skills = gained.skills;
  }
  return done(list.length < needed ? INCOMPLETE : OK, skills, scores);
}

export function addAllocation(scores: CwnScores, allocation: Allocation): CwnScores {
  const out = { ...scores };
  for (const a of CWN_ATTRIBUTES) out[a] += allocation[a] ?? 0;
  return out;
}
