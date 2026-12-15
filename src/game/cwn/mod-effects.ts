// What fitted gear mods do to the sheet and combat numbers (docs/rules-adaptation.md, Gear mods;
// vendor/cwn-srd/ 2.8.3, 3.3.4, 3.4.5, 3.6.6, 3.8.2). A lapsed mod's bonus is off while the item
// works; a mod a week unkept stops the item.
import type {
  CwnData,
  CyberModRule,
  FittedMod,
  ModRules,
  Operator,
} from '../../data/schemas/cwn/index.ts';
import { capModBonus, ITEM_FAILS_AFTER_DAYS, MOD_FAILS_AFTER_DAYS } from '../../rules/cwn/mods.ts';

/** 2.8.3: a day without upkeep and the mod stops working. */
export const lapsed = (m: FittedMod): boolean => (m.days ?? 0) >= MOD_FAILS_AFTER_DAYS;

/** 2.8.3: a mod a week without upkeep stops the item it's on. */
export const stopped = (mods: readonly FittedMod[] = []): boolean =>
  mods.some((m) => (m.days ?? 0) >= ITEM_FAILS_AFTER_DAYS);

/** The rules of the fitted mods still working; unplayed ids do nothing. */
function working<R extends { id: string }>(
  rules: readonly R[],
  mods: readonly FittedMod[] = [],
): R[] {
  return mods.filter((m) => !lapsed(m)).flatMap((m) => rules.filter((r) => r.id === m.id));
}

const sum = <R>(rs: readonly R[], f: (r: R) => number | undefined) =>
  rs.reduce((n, r) => n + (f(r) ?? 0), 0);

/** The cyber systems that still work, by id: those no week-lapsed mod has stopped. */
export const workingCyber = (o: Pick<Operator, 'cyber'>): string[] =>
  o.cyber.filter((c) => !stopped(c.mods)).map((c) => c.id);

export interface WeaponModEffects {
  hit: number;
  damage: number;
  shock: number;
  /** What Integral Toxins adds (damage under the cap), against all but drones and machines. */
  toxin: { damage: number; shock: number };
  magazineTimes: number;
  vsMachines: boolean;
  stun: boolean;
  /** Combat actions the mods name (Shock Burst, Thermal Charge); nothing plays them yet. */
  actions: string[];
}

/**
 * A weapon's working mods, those needing a Gunlink or Cranial Jack only with one working, plus a
 * Targeting Processor's bonus. Hit and damage bonuses stop at the cap; Shock doesn't (3.4.5).
 */
export function weaponModEffects(
  rules: ModRules,
  mods: readonly FittedMod[] | undefined,
  cyber: readonly string[],
  targeting = 0,
): WeaponModEffects {
  const rs = working(rules.weapon, mods).filter(
    (r) => !r.needsCyber || r.needsCyber.some((c) => cyber.includes(c)),
  );
  const cap = (n: number) => capModBonus(n, rules.cap);
  const hit = targeting + sum(rs, (r) => r.hit);
  const damage = sum(rs, (r) => r.damage);
  const toxin = sum(rs, (r) => r.toxin);
  return {
    hit: cap(hit),
    damage: cap(damage),
    shock: sum(rs, (r) => r.shock),
    toxin: { damage: cap(damage + toxin) - cap(damage), shock: toxin },
    magazineTimes: rs.reduce((n, r) => n * (r.magazineTimes ?? 1), 1),
    vsMachines: rs.some((r) => r.vsMachines),
    stun: rs.some((r) => r.stun),
    actions: rs.flatMap((r) => (r.action ? [r.action] : [])),
  };
}

export interface ArmorModEffects {
  ac: number;
  soak: number;
  traumaTarget: number;
  /** A mod a week unkept: the armor gives no AC (2.8.3). */
  stopped: boolean;
}

export function armorModEffects(rules: ModRules, mods?: readonly FittedMod[]): ArmorModEffects {
  const rs = working(rules.armor, mods);
  return {
    ac: sum(rs, (r) => r.ac),
    soak: sum(rs, (r) => r.soak),
    traumaTarget: sum(rs, (r) => r.traumaTarget),
    stopped: stopped(mods),
  };
}

export interface DroneModEffects {
  fittings: number;
  hardpoints: number;
  move: number;
  ac: number;
  /** A share of the base hit points, rounded up. */
  hpPercent: number;
  /** A mod a week unkept: the drone can't fly (2.8.3). */
  grounded: boolean;
}

export const NO_DRONE_MODS: DroneModEffects = {
  fittings: 0,
  hardpoints: 0,
  move: 0,
  ac: 0,
  hpPercent: 0,
  grounded: false,
};

export function droneModEffects(rules: ModRules, mods?: readonly FittedMod[]): DroneModEffects {
  const rs = working(rules.drone, mods);
  return {
    fittings: sum(rs, (r) => r.fittings),
    hardpoints: sum(rs, (r) => r.hardpoints),
    move: sum(rs, (r) => r.move),
    ac: sum(rs, (r) => r.ac),
    hpPercent: sum(rs, (r) => r.hpPercent),
    grounded: stopped(mods),
  };
}

/** A cyber system's working mods, or none when no mod rules apply (operator creation). */
export function cyberMods(rules: ModRules | null, mods?: readonly FittedMod[]): CyberModRule[] {
  return rules ? working(rules.cyber, mods) : [];
}

/** Each implant's System Strain, less a working Tailored Interface (3.6.6); unknown ids count 0. */
export function implantStrains(
  data: CwnData,
  rules: ModRules,
  cyber: readonly { id: string; mods?: readonly FittedMod[] | undefined }[],
): number[] {
  // A system stopped by a week-unkept mod weighs nothing on magic (Sam's call).
  return cyber
    .filter((c) => !stopped(c.mods))
    .map((c) =>
      Math.max(
        0,
        (data.cyberware.find((x) => x.id === c.id)?.strain ?? 0) +
          sum(cyberMods(rules, c.mods), (r) => r.strain),
      ),
    );
}

/** Targeting Processor: its bonus to hit with guns, once however many (3.6.6). */
export function targetingHit(rules: ModRules, o: Pick<Operator, 'cyber'>): number {
  const working = o.cyber.filter((c) => !stopped(c.mods));
  return Math.max(
    0,
    ...working.flatMap((c) => cyberMods(rules, c.mods).map((r) => r.firearmHit ?? 0)),
  );
}

/** Low Maintenance: the system needs no monthly maintenance while the mod works (3.6.6). */
export const needsNoUpkeep = (rules: ModRules, mods?: readonly FittedMod[]): boolean =>
  cyberMods(rules, mods).some((r) => r.noUpkeep);
