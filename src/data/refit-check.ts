// Problems with what a garage sells and mounts (data/content/chrome/vehicle-rules.json, `refit`):
// unknown or repeated parts, fittings that do nothing, and guns that can't be sold or mounted.
import type { CwnData, VehicleRules } from './schemas/cwn/index.ts';

/** What says how often a fitting fits and on what, rather than what it does. */
const LIMITS = ['id', 'max', 'minSize', 'maxSize', 'text'];

export function refitProblems(cwn: CwnData, rules: VehicleRules): string[] {
  const { fittings, guns, crewGuns } = rules.refit;
  const problems: string[] = [];
  const all = [...fittings, ...guns, ...crewGuns];
  for (const id of new Set(all.filter((x, i) => all.indexOf(x) !== i)))
    problems.push(`refit: ${id} is listed twice`);
  const known = [...cwn['vehicle-fittings'], ...rules.houseFittings];
  for (const id of fittings) {
    const fitting = known.find((f) => f.id === id);
    const rule = rules.fittings.find((f) => f.id === id) ?? {};
    const does = Object.keys(rule).some((k) => !LIMITS.includes(k));
    if (!fitting) problems.push(`refit: unknown fitting ${id}`);
    else if (!does && fitting.power >= 0) problems.push(`refit: ${id} does nothing`);
  }
  for (const id of [...guns, ...crewGuns]) {
    const w = cwn.weapons.find((x) => x.id === id);
    if (!w) problems.push(`refit: unknown gun ${id}`);
    // vendor/cwn-srd/ 3.9.3: a mounted gun fires for its damage; a grenade launcher has none.
    else if (!w.damage || !['firearm', 'heavy'].includes(w.category))
      problems.push(`refit: ${id} can't be mounted`);
    else if (guns.includes(id) && w.restricted) problems.push(`refit: ${id} isn't sold openly`);
  }
  return problems;
}
