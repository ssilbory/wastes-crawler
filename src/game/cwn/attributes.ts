// vendor/cwn-srd/ 1.1.1 Generating Attributes.
import type { Attribute } from '../../data/schemas/index.ts';
import type { CwnScores } from '../../rules/cwn/core.ts';
import {
  CWN_ARRAY,
  CWN_ATTRIBUTES,
  isCwnArray,
  SUBSTITUTE_SCORE,
} from '../../rules/cwn/creation.ts';
import { fail, INCOMPLETE, OK, type AttributeChoice, type StepStatus } from './choices.ts';

export interface AttributeOutcome {
  status: StepStatus;
  /** The base scores, before any background bonus; null until all six are set. */
  scores: CwnScores | null;
}

const scoresOf = (values: readonly number[]): CwnScores =>
  Object.fromEntries(CWN_ATTRIBUTES.map((a, i) => [a, values[i] as number])) as CwnScores;

export function evaluateAttributes(choice: AttributeChoice | null): AttributeOutcome {
  if (!choice) return { status: INCOMPLETE, scores: null };
  if (choice.kind === 'roll') {
    const { rolled } = choice;
    if (rolled.length !== 6 || rolled.some((s) => !Number.isInteger(s) || s < 3 || s > 18)) {
      return { status: fail('six rolled scores of 3 to 18 are needed'), scores: null };
    }
    const scores = scoresOf(rolled);
    if (choice.swap) scores[choice.swap] = SUBSTITUTE_SCORE;
    return { status: OK, scores };
  }
  const placed = CWN_ATTRIBUTES.map((a) => choice.scores[a]);
  if (placed.some((s) => s === undefined)) return { status: INCOMPLETE, scores: null };
  if (!isCwnArray(placed as number[])) {
    return { status: fail(`use each of ${CWN_ARRAY.join(', ')} once`), scores: null };
  }
  return { status: OK, scores: scoresOf(placed as number[]) };
}

/** The array values not yet placed, for the array picker. */
export function unplacedArrayValues(scores: Partial<Record<Attribute, number>>): number[] {
  const left = [...CWN_ARRAY];
  for (const v of Object.values(scores)) {
    const i = left.indexOf(v);
    if (i >= 0) left.splice(i, 1);
  }
  return left;
}
