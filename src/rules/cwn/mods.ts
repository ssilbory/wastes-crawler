// Mods on the Cities Without Number SRD (vendor/cwn-srd/): 2.8.2 Crafting Mods (build time, skill),
// 2.8.3 Maintaining Mods, and 3.9.4 Vehicle Mods (costs as a share of the base cost).

/** 3.9.4: a vehicle mod costs a share of the vehicle's base cost (rounded up to the dollar). */
export function modCost(baseCost: number, percent: number): number {
  return Math.ceil((baseCost * percent) / 100);
}

/** 3.9.4: vehicle mods need both Fix and Drive to build and maintain (Drive-0 still needs Drive). */
export function canBuildMod(
  fix: number | null,
  drive: number | null,
  mod: { fix: number; drive: number },
): boolean {
  return fix !== null && fix >= mod.fix && drive !== null && drive >= mod.drive;
}

/**
 * 2.8.2: a week per minimum skill level of the mod (Fix and Drive together), halved with an
 * assistant of at least Fix-0, and halved again for working nothing but eat, sleep, and work.
 */
export function modBuildDays(
  mod: { fix: number; drive: number },
  assistant: boolean,
  fullTime: boolean,
): number {
  const days = 7 * Math.max(1, mod.fix + mod.drive);
  return Math.ceil(days / (assistant ? 2 : 1) / (fullTime ? 2 : 1));
}

/** 2.8.3: a tech keeps up Int modifier + Con modifier + three times their Fix skill in mods. */
export function maintenanceScore(intMod: number, conMod: number, fix: number | null): number {
  return fix === null ? 0 : Math.max(0, intMod + conMod + 3 * fix);
}

/** 2.8.3: a mod a day without upkeep stops working; a week, and its vehicle stops too. */
export const MOD_FAILS_AFTER_DAYS = 1;
export const VEHICLE_FAILS_AFTER_DAYS = 7;
