// vendor/cwn-srd/ 1.5.0 Edges (1.5.1 the Underdog Rule, 1.5.2 Common Edges, 1.5.3 Magical Edges),
// 1.6.0 Foci, and 6.3.0 (the Graced take no other magic Edge). Magic Edges need a character made
// with magic on, and Edges and foci whose systems come later can still be taken
// (docs/rules-adaptation.md, Chrome Wastes and Chrome Wastes magic).
import type { Attribute } from '../../data/schemas/index.ts';
import type { CwnData, CwnFocus } from '../../data/schemas/cwn/index.ts';
import { cwnModifier, type CwnScores } from '../../rules/cwn/core.ts';
import { CWN_ATTRIBUTES, underdogEligible, type Skills } from '../../rules/cwn/creation.ts';
import {
  edgeKey,
  fail,
  focusKey,
  grantKey,
  INCOMPLETE,
  OK,
  type OperatorChoices,
  type StepStatus,
} from './choices.ts';
import { applyGrant, type Asks } from './skill-picks.ts';

export const BASE_EDGES = 2;
export const PRODIGY_SCORE = 18;
/** Prodigy's +3 and All Natural's picks may reach +3 (1.5.2, 1.6.1). */
export const BOOSTED_CAP = 3;

export interface HeldFocus {
  id: string;
  level: 1 | 2;
}

export interface EdgeFociOutcome {
  edges: StepStatus;
  foci: StepStatus;
  skills: Skills;
  held: HeldFocus[];
  /** Focus picks allowed: one, plus one per Focused (1.6.0). */
  focusSlots: number;
  /** Final scores, with Prodigy's 18. */
  scores: CwnScores | null;
  modifierBonuses: Partial<Record<Attribute, number>>;
  modifiers: Record<Attribute, number> | null;
  /** Whether the modifiers allow the Underdog Rule's bonus Edge. */
  underdogAllowed: boolean;
  /** The skill picks the Edges and foci ask for. */
  asks: Asks;
}

/** Each attribute's modifier with the given bonuses, held to +3 for boosted ones. */
export function finalModifiers(
  scores: CwnScores,
  bonuses: Partial<Record<Attribute, number>>,
): Record<Attribute, number> {
  return Object.fromEntries(
    CWN_ATTRIBUTES.map((a) => [a, cwnModifier(scores[a], bonuses[a] ?? 0, BOOSTED_CAP)]),
  ) as Record<Attribute, number>;
}

/** Raises a held focus by one level, or adds it at level 1; an error past its last level. */
function raise(held: HeldFocus[], focus: CwnFocus, level: 1 | 2): string | null {
  const have = held.find((h) => h.id === focus.id);
  if (!have) {
    held.push({ id: focus.id, level });
    return null;
  }
  if (have.level === 2 || focus.level2 === null) return `${focus.name} has no further level`;
  have.level = 2;
  return null;
}

export function evaluateEdgesAndFoci(
  data: CwnData,
  choices: OperatorChoices,
  startSkills: Skills,
  scores: CwnScores | null,
): EdgeFociOutcome {
  let skills = startSkills;
  const asks: Asks = {};
  const held: HeldFocus[] = [];
  const bonuses: Partial<Record<Attribute, number>> = {};
  let edges: StepStatus = choices.edges.length < BASE_EDGES ? INCOMPLETE : OK;
  let foci: StepStatus = OK;
  const edgeFail = (message: string) => {
    if (edges.state !== 'error') edges = fail(message);
  };
  const focusFail = (message: string) => {
    if (foci.state !== 'error') foci = fail(message);
  };
  const grant = (
    key: (n: number) => string,
    list: CwnFocus['bonusSkills'],
    onFail: (m: string) => void,
    onWait: () => void,
  ) => {
    list.forEach((g, n) => {
      const r = applyGrant(
        data,
        skills,
        g,
        choices.skillPicks[key(n)],
        (o) => {
          asks[key(n)] = o;
        },
        choices.magic,
      );
      if ('error' in r) {
        if (r.error.state === 'error') onFail(r.error.message);
        else onWait();
      } else skills = r.skills;
    });
  };
  const waitEdges = () => {
    if (edges.state === 'ok') edges = INCOMPLETE;
  };
  const waitFoci = () => {
    if (foci.state === 'ok') foci = INCOMPLETE;
  };

  // Edges, in order, with their bonus skills and granted foci.
  const seen = new Set<string>();
  choices.edges.forEach((id, i) => {
    const edge = data.edges.find((e) => e.id === id);
    if (!edge) return edgeFail(`unknown Edge ${id}`);
    if (edge.magic && !choices.magic) return edgeFail(`${edge.name} needs magic switched on`);
    if (seen.has(id) && !edge.repeatable) return edgeFail(`${edge.name} can only be taken once`);
    seen.add(id);
    grant((n) => edgeKey(i, n), edge.bonusSkills, edgeFail, waitEdges);
    if (edge.grantsFocus) {
      const focus = data.foci.find((f) => f.id === edge.grantsFocus?.id) as CwnFocus;
      held.push({ id: focus.id, level: 2 });
      grant(grantKey, focus.bonusSkills, edgeFail, waitEdges);
    }
  });
  // 6.3.0: the Graced can't also be mages or summoners. The Underdog Rule's bonus Edge can't be a
  // magic one (1.5.1), which a third Edge never needs to be: no two magic Edges go with the Graced.
  if (seen.has('graced') && (seen.has('spellcaster') || seen.has('summoner'))) {
    edgeFail('the Graced can’t also take Spellcaster or Summoner');
  }
  if (seen.has('prodigy')) {
    if (!choices.prodigy) waitEdges();
    else if (choices.prodigy === 'con')
      edgeFail('Prodigy can raise any attribute but Constitution');
    else bonuses[choices.prodigy] = 1;
  }

  // Foci, in order: a repeat raises the focus to level 2, and only level 1 grants skills.
  const focusSlots = 1 + choices.edges.filter((e) => e === 'focused').length;
  if (choices.foci.length > focusSlots) focusFail(`only ${focusSlots} focus picks`);
  else if (choices.foci.length < focusSlots) waitFoci();
  choices.foci.forEach((id, i) => {
    const focus = data.foci.find((f) => f.id === id);
    if (!focus) return focusFail(`unknown focus ${id}`);
    const first = !held.some((h) => h.id === id);
    const problem = raise(held, focus, 1);
    if (problem) return focusFail(problem);
    if (first) grant((n) => focusKey(i, n), focus.bonusSkills, focusFail, waitFoci);
  });
  if (held.some((h) => h.id === 'all-natural')) {
    if (seen.has('wired')) focusFail('All Natural can’t take cyber, so it can’t go with Wired');
    // 1.6.1: with magic in play, no magical Edge goes with All Natural.
    if (choices.edges.some((id) => data.edges.find((e) => e.id === id)?.magic)) {
      focusFail('All Natural can’t go with a magic Edge');
    }
    if (!choices.allNatural) waitFoci();
    else bonuses[choices.allNatural] = (bonuses[choices.allNatural] ?? 0) + 1;
  }

  const final =
    scores && choices.prodigy && seen.has('prodigy')
      ? { ...scores, [choices.prodigy]: PRODIGY_SCORE }
      : scores;
  const modifiers = final ? finalModifiers(final, bonuses) : null;
  const underdogAllowed = modifiers !== null && underdogEligible(modifiers);
  if (choices.edges.length > BASE_EDGES + 1) edgeFail('at most three Edges');
  else if (choices.edges.length === BASE_EDGES + 1) {
    if (!modifiers) waitEdges();
    else if (!underdogAllowed) {
      edgeFail('a third Edge needs attribute modifiers summing to -1 or less (the Underdog Rule)');
    } else if (seen.has('prodigy')) edgeFail('the Underdog Rule can’t go with Prodigy');
  }
  return {
    edges,
    foci,
    skills,
    held,
    focusSlots,
    scores: final,
    modifierBonuses: bonuses,
    modifiers,
    underdogAllowed,
    asks,
  };
}
