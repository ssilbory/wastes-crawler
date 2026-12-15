// A Chrome Wastes summoner's spirits and Effort (vendor/cwn-srd/ 6.2.0 to 6.2.8), with Sam's calls
// in docs/rules-adaptation.md (Chrome Wastes summoners): designs are made at the rig and summoned
// from the list; only the powers in data/content/chrome/magic-rules.json can be picked.
import type { Attribute } from '../../data/schemas/index.ts';
import type {
  CwnData,
  ModRules,
  Operator,
  SpiritDesign,
  SpiritForm,
} from '../../data/schemas/cwn/index.ts';
import { summonerEffortMax } from '../../rules/cwn/summoning.ts';
import type { Result } from './advance.ts';
import type { SummonKit } from './combat/types.ts';
import type { ChromeRules } from './evaluate.ts';
import { implantStrains } from './mod-effects.ts';

export const SUMMONER = 'summoner';
export const isSummoner = (o: { edges: readonly string[] }) => o.edges.includes(SUMMONER);
export const summonOf = (o: Operator): number => o.skills.summon ?? 0;

/** 6.2.1 and 6.2.2: the summoner's full Effort; 0 for everyone else. */
export function summonEffortMaxOf(
  data: CwnData,
  o: Operator,
  modifiers: Record<Attribute, number>,
  mods: ModRules,
): number {
  if (!isSummoner(o)) return 0;
  const strains = implantStrains(data, mods, o.cyber);
  return summonerEffortMax(modifiers.con, modifiers.cha, summonOf(o), strains);
}

export const formOf = (data: CwnData, design: SpiritDesign): SpiritForm =>
  data['spirit-forms'].find((f) => f.id === design.form) as SpiritForm;

/** What's wrong with a design, or null (6.2.3.1 steps 2 to 5, 6.2.8). */
export function designProblem(
  data: CwnData,
  rules: ChromeRules,
  design: SpiritDesign,
): string | null {
  const form = data['spirit-forms'].find((f) => f.id === design.form);
  if (!form) return `unknown form ${design.form}`;
  if (design.name.trim() === '') return 'name its nature';
  if (new Set(design.powers).size !== design.powers.length) return 'each power once';
  for (const id of design.powers) {
    const rule = rules.magic.spiritPowers.find((p) => p.id === id);
    if (!rule) return `${id} isn't a power the game plays`;
    if (rule.physical && form.kind !== 'physical') return `${id} needs a Physical Form`;
    if (rule.needs && !design.powers.includes(rule.needs)) return `${id} needs ${rule.needs}`;
  }
  return null;
}

/** Keeps a design (new or changed) on the summoner. */
export function saveDesign(
  data: CwnData,
  rules: ChromeRules,
  o: Operator,
  design: SpiritDesign,
): Result {
  if (!isSummoner(o)) return { ok: false, reason: `${o.name} isn't a Summoner` };
  const problem = designProblem(data, rules, design);
  if (problem) return { ok: false, reason: problem };
  const designs = o.designs.some((d) => d.id === design.id)
    ? o.designs.map((d) => (d.id === design.id ? design : d))
    : [...o.designs, design];
  return { ok: true, operator: { ...o, designs } };
}

export function dropDesign(o: Operator, id: string): Operator {
  return { ...o, designs: o.designs.filter((d) => d.id !== id) };
}

/** 6.2.3.1 step 3: Form II from the 5th level, Form III from the 9th. */
export function formProblem(data: CwnData, o: Operator, design: SpiritDesign): string | null {
  const form = formOf(data, design);
  return o.level < form.minLevel ? `${form.name} needs level ${form.minLevel}` : null;
}

/** What a summoner summons with in a fight, at full Effort; null for everyone else. */
export function summonKit(
  data: CwnData,
  o: Operator,
  modifiers: Record<Attribute, number>,
  mods: ModRules,
): SummonKit | null {
  if (!isSummoner(o)) return null;
  const effort = summonEffortMaxOf(data, o, modifiers, mods);
  return {
    summon: summonOf(o),
    level: o.level,
    designs: o.designs,
    forms: data['spirit-forms'],
    dayEffort: effort,
    effort,
    dayCommitted: 0,
    cha: modifiers.cha,
    immediate: 0,
    hitDice: 0,
  };
}
