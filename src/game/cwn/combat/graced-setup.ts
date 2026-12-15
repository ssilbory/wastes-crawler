// A Graced's arts as a fight needs them (vendor/cwn-srd/ 6.3.1.1), and Enhanced Reflexes (3.6.7.7)
// from cyber or Alacrity; Sam's calls in docs/rules-adaptation.md (Chrome Wastes Graced).
import type { Attribute } from '../../../data/schemas/index.ts';
import type { CwnData, Operator } from '../../../data/schemas/cwn/index.ts';
import { instinctRolls } from '../../../rules/cwn/graced.ts';
import type { ChromeRules } from '../evaluate.ts';
import { ARCANE_SKILL } from '../graced.ts';
import { workingCyber } from '../mod-effects.ts';
import type { GracedKit, ReflexKit } from './graced-kit.ts';
import { bladeLines } from './weapon-lines.ts';

/** The arts at work in a fight; null for anyone without lit arts. */
export function gracedKit(
  data: CwnData,
  o: Operator,
  lit: readonly string[],
  attackBonus: number,
  modifiers: Record<Attribute, number>,
): GracedKit | null {
  if (lit.length === 0) return null;
  const has = (id: string) => lit.includes(id);
  return {
    level: o.level,
    pavis: has('occult-pavis'),
    spiritbane: has('spiritbane'),
    rerollRound: null,
    vitality: has('refulgent-vitality'),
    blades: has('blades-of-will') ? bladeLines(data, o, attackBonus, modifiers) : [],
    conjuredRound: null,
    instinct: has('martial-instinct') ? instinctRolls(o.skills) : null,
    skill: has(ARCANE_SKILL) ? o.artSkill : null,
  };
}

/**
 * Enhanced Reflexes, installed or as Alacrity: the best of them, since a second set of reflexes
 * adds nothing to the first (Sam's call).
 */
export function reflexKit(
  rules: ChromeRules,
  o: Operator,
  lit: readonly string[],
): ReflexKit | null {
  const sources = [
    ...workingCyber(o),
    ...rules.magic.arts.filter((a) => a.as !== undefined && lit.includes(a.id)).map((a) => a.as),
  ];
  const best = rules.cyber.systems
    .filter((s) => s.reflexes !== undefined && sources.includes(s.id))
    .map((s) => s.reflexes as { uses: number; move: boolean })
    .sort((a, b) => b.uses - a.uses || Number(b.move) - Number(a.move))[0];
  return best ? { uses: best.uses, move: best.move, usedRound: null, action: false } : null;
}
