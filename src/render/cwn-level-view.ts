// What a Chrome Wastes level brought (vendor/cwn-srd/ 2.7.1; Sam's calls, docs/rules-adaptation.md,
// Chrome Wastes: Advancement): hit points, attack bonus, and saves against the operator before the
// levels, then the skill points and Focus and Edge picks left to spend. The fantasy game's
// level-up summary is level-view.ts.
import type { CwnData, Operator, WastesWorld } from '../data/schemas/cwn/index.ts';
import type { ChromeRules } from '../game/cwn/evaluate.ts';
import { operatorSheet } from '../game/cwn/sheet.ts';
import type { CwnSave } from '../rules/cwn/core.ts';

const SAVES: Record<CwnSave, string> = {
  physical: 'Physical',
  evasion: 'Evasion',
  mental: 'Mental',
  luck: 'Luck',
};

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** The points and picks an operator has left to spend at the rig. */
export function pendingLines(o: Operator): string[] {
  const lines = [
    ...(o.skillPoints > 0 ? [`${plural(o.skillPoints, 'skill point')} to spend.`] : []),
    ...(o.pendingFoci > 0 ? [`${plural(o.pendingFoci, 'Focus pick')} to take.`] : []),
    ...(o.pendingEdges > 0 ? [`${plural(o.pendingEdges, 'Edge pick')} to take.`] : []),
  ];
  return lines.length > 0 ? lines : ['Nothing left to spend.'];
}

/** The level's lines: against what the operator was before the levels, if that is known. */
export function cwnLevelSummary(
  data: CwnData,
  rules: ChromeRules,
  o: Operator,
  before: WastesWorld['levelUps'][string] | null,
): string[] {
  const now = operatorSheet(data, rules, o).numbers;
  const saves = (Object.keys(SAVES) as CwnSave[]).map((s) => [s, now.saves[s]] as const);
  if (!before)
    return [
      `${o.name}, level ${o.level}: ${o.maxHp} hit points, attack bonus +${now.attackBonus}.`,
      `Saves: ${saves.map(([s, n]) => `${SAVES[s]} ${n}+`).join(', ')}.`,
      ...pendingLines(o),
    ];
  const was = operatorSheet(data, rules, { ...o, level: before.level }).numbers;
  const changed = saves.filter(([s, n]) => n !== was.saves[s]);
  return [
    `${o.name} reaches level ${o.level}.`,
    `Hit points ${before.maxHp} → ${o.maxHp} (+${o.maxHp - before.maxHp}).`,
    ...(now.attackBonus !== was.attackBonus
      ? [`Attack bonus +${was.attackBonus} → +${now.attackBonus}.`]
      : []),
    ...(changed.length > 0
      ? [`Saves: ${changed.map(([s, n]) => `${SAVES[s]} ${was.saves[s]}+ → ${n}+`).join(', ')}.`]
      : []),
    ...pendingLines(o),
  ];
}
