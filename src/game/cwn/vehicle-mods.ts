// A vehicle's mods (vendor/cwn-srd/ 3.9.4, and the house chassis and engine tiers in
// docs/rules-adaptation.md): what they add to its numbers, and what's wrong with them.
import type { CwnData, Vehicle, VehicleMod, VehicleRules } from '../../data/schemas/cwn/index.ts';

/** The SRD's mods and the house ones. */
export function modsOf(data: CwnData, rules: VehicleRules): VehicleMod[] {
  return [...data['vehicle-mods'], ...rules.houseMods];
}

export interface ModEffects {
  armor: number;
  ac: number;
  speed: number;
  hp: number;
  mass: number;
  power: number;
  crew: number;
  supplementaryTanks: boolean;
  problems: string[];
}

const pct = (base: number, percent: number) =>
  Math.sign(percent) * Math.ceil((base * Math.abs(percent)) / 100);

/**
 * What the mods add, each once unless its rule says otherwise, and each house tier after the one
 * before it. Shares of HP and Mass are of the model's base numbers, rounded up (3.9.4).
 */
export function modEffects(
  data: CwnData,
  rules: VehicleRules,
  v: Vehicle,
  mods: readonly string[],
): ModEffects {
  const fx: ModEffects = {
    armor: 0,
    ac: 0,
    speed: 0,
    hp: 0,
    mass: 0,
    power: 0,
    crew: 0,
    supplementaryTanks: false,
    problems: [],
  };
  const all = modsOf(data, rules);
  const counts = new Map<string, number>();
  for (const id of mods) {
    const mod = all.find((m) => m.id === id);
    if (!mod) {
      fx.problems.push(`unknown mod ${id}`);
      continue;
    }
    const rule = rules.mods.find((r) => r.id === id);
    const n = (counts.get(id) ?? 0) + 1;
    counts.set(id, n);
    if (n > (rule?.maxBySize?.[v.size] ?? 1)) fx.problems.push(`${mod.name} is already on it`);
    if (rule?.requires && !mods.includes(rule.requires)) {
      // cwn-check makes sure every tier's prerequisite is a real mod.
      const need = all.find((m) => m.id === rule.requires) as VehicleMod;
      fx.problems.push(`${mod.name} needs ${need.name}`);
    }
    if (!rule) continue;
    fx.armor += rule.armor ?? 0;
    fx.ac += rule.ac ?? 0;
    fx.speed += rule.speed ?? 0;
    fx.hp += (rule.hp ?? 0) + pct(v.hp, rule.hpPercent ?? 0);
    fx.mass +=
      (rule.mass ?? 0) + (rule.massBySize?.[v.size] ?? 0) + pct(v.mass, rule.massPercent ?? 0);
    fx.power += (rule.power ?? 0) + (rule.powerBySize?.[v.size] ?? 0);
    fx.crew += rule.crewBySize?.[v.size] ?? 0;
    fx.supplementaryTanks ||= rule.supplementaryTanks === true;
  }
  return fx;
}
