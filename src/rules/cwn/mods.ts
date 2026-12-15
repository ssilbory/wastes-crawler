// Mods on the Cities Without Number SRD (vendor/cwn-srd/): 2.8.2 Crafting Mods (build time, skill),
// 2.8.3 Maintaining Mods, 3.3.4, 3.4.5, 3.6.6, 3.8.2, and 3.9.4 (each kind's mods), and the
// Tinker, Ace Driver, and Cyberdoc foci (1.6.1).

/** 3.6.6, 3.8.2, 3.9.4: a mod's price as a share of the base cost (rounded up to the dollar). */
export function modCost(baseCost: number, percent: number): number {
  return Math.ceil((baseCost * percent) / 100);
}

/**
 * The skills a mod needs: Fix, plus Drive for drones and vehicles (3.8.2, 3.9.4) or Heal for
 * cyberware (3.6.6). Weapons and armor need Fix alone (3.3.4, 3.4.5).
 */
export interface ModNeeds {
  fix: number;
  drive?: number;
  heal?: number;
}

/** A tech's mod skills (null untrained) and their Tinker focus level (0 without it). */
export interface ModTech {
  fix: number | null;
  drive: number | null;
  heal: number | null;
  tinker: number;
}

/** 1.6.1 Tinker 2: Fix counts one level higher for mods, up to Fix-5. */
export const TINKER_FIX_MAX = 5;

export function modFix(fix: number | null, tinker: number): number | null {
  if (fix === null || tinker < 2) return fix;
  return Math.min(TINKER_FIX_MAX, fix + 1);
}

const meets = (have: number | null, need: number | undefined) =>
  need === undefined || (have !== null && have >= need);

/** 2.8.2, 2.8.3: a tech builds and keeps up only mods they have every skill for (Drive-0 needs Drive). */
export function canBuildMod(tech: ModTech, mod: ModNeeds): boolean {
  return (
    meets(modFix(tech.fix, tech.tinker), mod.fix) &&
    meets(tech.drive, mod.drive) &&
    meets(tech.heal, mod.heal)
  );
}

/**
 * 2.8.2: a week per minimum skill level of the mod (Fix plus Drive or Heal), halved with an
 * assistant of at least Fix-0, and halved again for working nothing but eat, sleep, and work.
 */
export function modBuildDays(mod: ModNeeds, assistant: boolean, fullTime: boolean): number {
  const days = 7 * Math.max(1, mod.fix + (mod.drive ?? 0) + (mod.heal ?? 0));
  return Math.ceil(days / (assistant ? 2 : 1) / (fullTime ? 2 : 1));
}

/**
 * 2.8.3: a tech keeps up Int modifier + Con modifier + three times their Fix skill in mods.
 * 1.6.1 Tinker 1 doubles it; Tinker 2 counts Fix one higher, up to Fix-5.
 */
export function maintenanceScore(
  intMod: number,
  conMod: number,
  fix: number | null,
  tinker = 0,
): number {
  const level = modFix(fix, tinker);
  if (level === null) return 0;
  return Math.max(0, intMod + conMod + 3 * level) * (tinker >= 1 ? 2 : 1);
}

/** A mod's price: dollars and special components (2.8.2). */
export interface ModBill {
  dollars: number;
  components: number;
}

/**
 * 1.6.1 Tinker 1: half the dollars (rounded up); Tinker 2: one fewer special component, down to
 * zero. A free mod (Ace Driver 2, Cyberdoc 2) costs neither.
 */
export function modBill(price: ModBill, tinker: number, free = false): ModBill {
  if (free) return { dollars: 0, components: 0 };
  return {
    dollars: tinker >= 1 ? Math.ceil(price.dollars / 2) : price.dollars,
    components: tinker >= 2 ? Math.max(0, price.components - 1) : price.components,
  };
}

/**
 * 1.6.1 Ace Driver 2: once per vehicle, a mod for free, needing no upkeep, that only its driver
 * can use (Sam's call: it works while they're in the crew). A week of downtime changes it.
 */
export function aceDriverFreeMod(aceLevel: number, vehicleHasOne: boolean): boolean {
  return aceLevel >= 2 && !vehicleHasOne;
}

export const ACE_FREE_MOD_CHANGE_DAYS = 7;

/**
 * 1.6.1 Cyberdoc 2: once per patient, a cyber mod built and installed for free, if the cyberdoc
 * has the skills to build it.
 */
export function cyberdocFreeMod(
  cyberdocLevel: number,
  patientHadOne: boolean,
  canBuild: boolean,
): boolean {
  return cyberdocLevel >= 2 && !patientHadOne && canBuild;
}

/** Sam's call: stripping a mod returns half its special components, rounded up (2.8.2). */
export function stripRefund(components: number): number {
  return Math.ceil(components / 2);
}

/** 3.4.5: mods' hit and damage bonuses stop at the cap; penalties pass through. */
export function capModBonus(total: number, cap: number): number {
  return Math.min(cap, total);
}

/** 2.8.3: a mod a day without upkeep stops working; a week, and the item it's on stops too. */
export const MOD_FAILS_AFTER_DAYS = 1;
export const ITEM_FAILS_AFTER_DAYS = 7;
