// Referential checks for data/content/chrome/mod-rules.json against data/cwn-srd's mod lists.
import type { CwnData, ModRules } from './schemas/cwn/index.ts';

const KINDS = [
  ['weapon', 'weapon-mods'],
  ['armor', 'armor-mods'],
  ['drone', 'drone-mods'],
  ['cyber', 'cyberware-mods'],
] as const;

/**
 * Problems with the gear mod rules: unknown or repeated mods, prerequisites that aren't played,
 * unknown cyber, and drone mods whose Fix level has no component count.
 */
export function modRulesProblems(cwn: CwnData, rules: ModRules): string[] {
  const problems: string[] = [];
  for (const [kind, file] of KINDS) {
    const srd = new Set(cwn[file].map((m) => m.id));
    const played = new Set<string>();
    for (const r of rules[kind]) {
      if (!srd.has(r.id)) problems.push(`${kind}: unknown mod ${r.id}`);
      if (played.has(r.id)) problems.push(`${kind}: ${r.id} is listed twice`);
      played.add(r.id);
    }
  }
  const armor = new Set(rules.armor.map((r) => r.id));
  for (const r of rules.armor)
    if (r.requires && !armor.has(r.requires))
      problems.push(`armor/${r.id}: needs ${r.requires}, which is not played`);
  const cyber = new Set(cwn.cyberware.map((c) => c.id));
  const named = [
    ...rules.weapon.flatMap((r) => (r.needsCyber ?? []).map((id) => [`weapon/${r.id}`, id])),
    ...rules.cyber.flatMap((r) =>
      [...(r.systems ?? []), ...(r.notOn ?? [])].map((id) => [`cyber/${r.id}`, id]),
    ),
  ];
  for (const [where, id] of named)
    if (!cyber.has(id as string)) problems.push(`${where}: unknown cyber ${id}`);
  for (const r of rules.drone) {
    const mod = cwn['drone-mods'].find((m) => m.id === r.id);
    if (mod && rules.droneComponents[mod.fix] === undefined)
      problems.push(`droneComponents: no count for Fix-${mod.fix}`);
  }
  return problems;
}
