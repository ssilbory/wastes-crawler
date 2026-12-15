// A Chrome Wastes mage's spells and Effort (vendor/cwn-srd/ 6.1.0 to 6.1.3), with Sam's calls in
// docs/rules-adaptation.md (Chrome Wastes mages): only the spells in data/content/chrome/
// magic-rules.json can be picked, and prepared spells change whenever no Effort is committed.
import type { Attribute } from '../../data/schemas/index.ts';
import type { CwnData, ModRules, Operator, Spell } from '../../data/schemas/cwn/index.ts';
import { CWN_UNTRAINED_ATTACK } from '../../rules/cwn/combat.ts';
import { mageEffortMax, preparedLimit } from '../../rules/cwn/magic.ts';
import type { Result } from './advance.ts';
import { fail, INCOMPLETE, OK, type OperatorChoices, type StepStatus } from './choices.ts';
import type { MageKit, PreparedSpell } from './combat/types.ts';
import type { ChromeRules } from './evaluate.ts';
import { implantStrains } from './mod-effects.ts';

export const SPELLCASTER = 'spellcaster';
export const isMage = (o: { edges: readonly string[] }) => o.edges.includes(SPELLCASTER);

/** The spells a mage may learn: the SRD's, where the game has a use for them. */
export function learnableSpells(data: CwnData, rules: ChromeRules): Spell[] {
  const usable = new Set(rules.magic.spells.map((s) => s.id));
  return data.spells.filter((s) => usable.has(s.id));
}

/** 6.1.0 and 6.1.3.1: a Spellcaster picks four starting spells; no one else picks any. */
export function evaluateSpells(
  data: CwnData,
  rules: ChromeRules,
  choices: Pick<OperatorChoices, 'edges' | 'spells'>,
): StepStatus {
  if (!isMage(choices))
    return choices.spells.length > 0 ? fail('only Spellcasters know spells') : OK;
  const known = new Set(learnableSpells(data, rules).map((s) => s.id));
  const unknown = choices.spells.find((s) => !known.has(s));
  if (unknown) return fail(`${unknown} isn't a spell a mage can learn`);
  if (new Set(choices.spells).size !== choices.spells.length) return fail('each spell once');
  const n = rules.magic.startingSpells;
  if (choices.spells.length > n) return fail(`${n} spells at most`);
  return choices.spells.length === n ? OK : INCOMPLETE;
}

/** 6.1.3.1: how many spells this mage can hold prepared. */
export const preparedLimitOf = (o: Operator): number => preparedLimit(o.level, o.skills.cast ?? 0);

/** 6.1.1 and 6.1.2: the mage's full Effort, given their modifiers; 0 for non-mages. */
export function effortMaxOf(
  data: CwnData,
  o: Operator,
  modifiers: Record<Attribute, number>,
  mods: ModRules,
): number {
  if (!isMage(o)) return 0;
  const strains = implantStrains(data, mods, o.cyber);
  return mageEffortMax(modifiers.int, modifiers.wis, o.skills.cast ?? 0, strains);
}

/** Prepares these spells: known ones, no repeats, no more than the limit (6.1.3.1). */
export function prepareSpells(o: Operator, spells: readonly string[]): Result {
  if (!isMage(o)) return { ok: false, reason: `${o.name} isn't a Spellcaster` };
  const stranger = spells.find((s) => !o.spells.includes(s));
  if (stranger) return { ok: false, reason: `${o.name} hasn't learned ${stranger}` };
  if (new Set(spells).size !== spells.length) return { ok: false, reason: 'each spell once' };
  const limit = preparedLimitOf(o);
  if (spells.length > limit)
    return { ok: false, reason: `${o.name} can prepare ${limit} spells at most` };
  return { ok: true, operator: { ...o, prepared: [...spells] } };
}

/** What a mage casts with in a fight, at full Effort; null for everyone else. */
export function mageKit(
  data: CwnData,
  rules: ChromeRules,
  o: Operator,
  modifiers: Record<Attribute, number>,
  attackBonus: number,
): MageKit | null {
  if (!isMage(o)) return null;
  const prepared = o.prepared.flatMap((id): PreparedSpell[] => {
    const spell = data.spells.find((s) => s.id === id);
    const rule = rules.magic.spells.find((r) => r.id === id);
    return spell && rule ? [{ id, name: spell.name, effort: spell.effort, rule }] : [];
  });
  const effort = effortMaxOf(data, o, modifiers, rules.mods);
  return {
    cast: o.skills.cast ?? 0,
    level: o.level,
    con: modifiers.con,
    int: modifiers.int,
    shootHit: attackBonus + modifiers.dex + (o.skills.shoot ?? CWN_UNTRAINED_ATTACK),
    heal: Math.max(0, o.skills.heal ?? 0),
    prepared,
    overcastTable: data.overcasting,
    dayEffort: effort,
    effort,
    dayCommitted: 0,
    castThisScene: [],
    disrupt: null,
  };
}
