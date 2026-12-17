// Problems with the guards settlements sell (docs/rules-adaptation.md, Chrome Wastes: Hired guards):
// ids or names used twice, stat lines that don't exist or have nothing to fight with, and a map
// whose settlements have no one to sell.
import type { CwnData, WastesContent } from './schemas/cwn/index.ts';

export function guardProblems(cwn: CwnData, w: WastesContent): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const g of w.guards) {
    const at = `guards/${g.id}`;
    if (seen.has(g.id)) problems.push(`${at}: the id is taken`);
    seen.add(g.id);
    const line = cwn.npcs.find((n) => n.id === g.npc);
    if (!line) problems.push(`${at}: unknown npc ${g.npc}`);
    else if (line.weapons.length === 0) problems.push(`${at}: ${g.npc} has no weapons`);
  }
  if (new Set(w.guardNames).size < w.guardNames.length)
    problems.push('guardNames: a name is listed twice');
  for (const m of w.maps)
    if (!w.guards.some((g) => g.minDepth <= m.depth)) problems.push(`${m.id}: no guards for hire`);
  return problems;
}
