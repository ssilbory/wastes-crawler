// Gear mods (docs/rules-adaptation.md, Gear mods; vendor/cwn-srd/ 2.8.2, 3.3.4, 3.4.5, 3.6.6,
// 3.8.2): who can work them, the mods the game plays, their price, and what each fits.
import type {
  ArmorModRule,
  CwnArmor,
  CwnData,
  CwnWeapon,
  CyberMod,
  CyberModRule,
  Cyberware,
  Drone,
  DroneMod,
  FittedMod,
  GearMod,
  ModRules,
  Operator,
  WeaponModRule,
} from '../../data/schemas/cwn/index.ts';
import { modCost, type ModBill, type ModNeeds, type ModTech } from '../../rules/cwn/mods.ts';

export type GearKind = 'weapon' | 'armor' | 'drone' | 'cyber';

export const focusLevel = (o: Pick<Operator, 'foci'>, id: string): number =>
  o.foci.find((f) => f.id === id)?.level ?? 0;

/** An operator's skills for mod work, with their Tinker level (1.6.1). */
export function modTech(o: Pick<Operator, 'skills' | 'foci'>): ModTech {
  return {
    fix: o.skills.fix ?? null,
    drive: o.skills.drive ?? null,
    heal: o.skills.heal ?? null,
    tinker: focusLevel(o, 'tinker'),
  };
}

/** A mod the game plays: its SRD name and text, the skills it needs, and its list price. */
export interface PlayedMod {
  id: string;
  name: string;
  text: string;
  needs: ModNeeds;
  /** Dollars as a share of the item's base cost (drones, cyber), or flat (weapons, armor). */
  percent: number | null;
  dollars: number;
  components: number;
}

/** The SRD mods of a kind that mod-rules.json plays, in its order; mods-check keeps them real. */
export function playedMods(data: CwnData, rules: ModRules, kind: GearKind): PlayedMod[] {
  const named = (m: { id: string; name: string; text: string }) => ({
    id: m.id,
    name: m.name,
    text: m.text,
  });
  return rules[kind].map((r): PlayedMod => {
    if (kind === 'drone') {
      const m = data['drone-mods'].find((x) => x.id === r.id) as DroneMod;
      const components = rules.droneComponents[m.fix] as number;
      const needs = { fix: m.fix, drive: m.drive };
      return { ...named(m), needs, percent: m.costPercent, dollars: 0, components };
    }
    if (kind === 'cyber') {
      const m = data['cyberware-mods'].find((x) => x.id === r.id) as CyberMod;
      const needs = { fix: m.fix, heal: m.heal };
      return { ...named(m), needs, percent: m.costPercent, dollars: 0, components: m.components };
    }
    const list = data[kind === 'weapon' ? 'weapon-mods' : 'armor-mods'];
    const m = list.find((x) => x.id === r.id) as GearMod;
    return {
      ...named(m),
      needs: { fix: m.fix },
      percent: null,
      dollars: m.cost,
      components: m.components,
    };
  });
}

/** The played mods a tech can build now: those with a combat action wait for the fight engine. */
export function buildableMods(data: CwnData, rules: ModRules, kind: GearKind): PlayedMod[] {
  const rows: readonly { id: string; action?: string | undefined }[] = rules[kind];
  const acts = new Set(rows.filter((r) => r.action).map((r) => r.id));
  return playedMods(data, rules, kind).filter((m) => !acts.has(m.id));
}

/** A played mod's list price on an item of this base cost (before Tinker; 1.6.1). */
export function listPrice(mod: PlayedMod, baseCost: number): ModBill {
  return {
    dollars: mod.percent === null ? mod.dollars : modCost(baseCost, mod.percent),
    components: mod.components,
  };
}

/** What a mod would go on: the item's record and the mods already fitted to it. */
export type ModTarget =
  | { kind: 'weapon'; item: CwnWeapon; mods: readonly FittedMod[] }
  | { kind: 'armor'; item: CwnArmor; mods: readonly FittedMod[] }
  | { kind: 'drone'; item: Drone; mods: readonly FittedMod[] }
  | { kind: 'cyber'; item: Cyberware; mods: readonly FittedMod[] };

/**
 * Why a mod can't go on an item, or null if it can: played, once only (2.8.2), and fitting the
 * item as its text says. Magic weapons aren't operators' gear, so they never take mods.
 */
export function modMisfit(
  data: CwnData,
  rules: ModRules,
  target: ModTarget,
  id: string,
): string | null {
  const mod = buildableMods(data, rules, target.kind).find((m) => m.id === id);
  if (!mod) return 'no such mod';
  const name = target.item.name;
  if (target.mods.some((m) => m.id === id)) return `the ${name} already has ${mod.name}`;
  if (target.kind === 'weapon') {
    const { fits } = rules.weapon.find((r) => r.id === id) as WeaponModRule;
    if (fits && !fits.includes(target.item.category as 'firearm'))
      return `${mod.name} doesn’t fit a ${name}`;
  }
  if (target.kind === 'armor') {
    if (target.item.kind === 'accessory') return `${mod.name} goes on a suit, not an accessory`;
    const { requires } = rules.armor.find((r) => r.id === id) as ArmorModRule;
    if (requires && !target.mods.some((m) => m.id === requires)) {
      const first = playedMods(data, rules, 'armor').find((m) => m.id === requires) as PlayedMod;
      return `${mod.name} needs ${first.name} first`;
    }
  }
  if (target.kind === 'cyber') {
    const r = rules.cyber.find((x) => x.id === id) as CyberModRule;
    const system = target.item;
    const fits =
      (r.systems ?? [system.id]).includes(system.id) &&
      !(r.notOn ?? []).includes(system.id) &&
      system.strain >= (r.minStrain ?? 0);
    if (!fits) return `${mod.name} doesn’t fit ${name}`;
  }
  return null;
}
