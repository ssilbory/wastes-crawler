// A vehicle with its fittings and mounted guns (vendor/cwn-srd/ 3.9.0 to 3.9.3): what it comes to
// and what's wrong with it. Gun mounts' Power and Mass are Sam's call (docs/rules-adaptation.md).
import type {
  CwnData,
  Vehicle,
  VehicleFitting,
  VehicleFittingRule,
  VehicleRules,
  VehicleSize,
} from '../../data/schemas/cwn/index.ts';
import { weaponSize } from '../../rules/cwn/drones.ts';
import { tankDays } from '../../rules/cwn/vehicles.ts';
import { modEffects } from './vehicle-mods.ts';

export interface VehicleLoadout {
  model: string;
  fittings: readonly string[];
  weapons: readonly string[];
  /** Working mods (3.9.4); vehicles bought at creation have none. */
  mods?: readonly string[];
}

export interface VehicleStats {
  name: string;
  size: VehicleSize | null;
  speed: number;
  armor: number;
  immunity: Vehicle['immunity'];
  ac: number;
  hp: number;
  traumaTarget: number;
  crew: number;
  power: number;
  powerUsed: number;
  mass: number;
  massUsed: number;
  hardpoints: number;
  /** Guns mounted, each on a hardpoint of its own. */
  guns: number;
  /** What the fittings offer a party: living quarters, a tool rack, a medbay. */
  services: string[];
  cost: number;
  extrasCost: number;
  restricted: boolean;
  /** Days of driving a full tank gives (Supplementary Tanks, 3.9.4). */
  tankDays: number;
  /** Halves the ram damage it takes as the rammer (Sam's call). */
  ramPlate: boolean;
  problems: string[];
}

/** What a vehicle can be short of: Power, Mass, and hardpoints for its guns. */
export type Room = 'power' | 'mass' | 'guns';

const OVER: Record<Room, (name: string, has: number, used: number) => string> = {
  power: (name, has, used) => `${used} Power is more than the ${name}'s ${has}`,
  mass: (name, has, used) => `${used} Mass is more than the ${name}'s ${has}`,
  guns: (name, has) => `the ${name} has ${has} hardpoint${has === 1 ? '' : 's'}`,
};

/** How much of each a vehicle has, and how much is used. */
export const roomOf = (s: VehicleStats): Record<Room, { has: number; used: number }> => ({
  power: { has: s.power, used: s.powerUsed },
  mass: { has: s.mass, used: s.massUsed },
  guns: { has: s.hardpoints, used: s.guns },
});

/** What a vehicle holds too much of, with how much too much and its line in `problems`. */
export function overloads(s: VehicleStats): { room: Room; by: number; problem: string }[] {
  const rooms = Object.entries(roomOf(s)) as [Room, { has: number; used: number }][];
  return rooms.flatMap(([room, { has, used }]) =>
    used > has ? [{ room, by: used - has, problem: OVER[room](s.name, has, used) }] : [],
  );
}

const SIZE_ORDER: Record<VehicleSize, number> = { small: 0, medium: 1, large: 2 };
const atLeast = (size: VehicleSize, min: VehicleSize) => SIZE_ORDER[size] >= SIZE_ORDER[min];

const ruleOf = (rules: VehicleRules, id: string): VehicleFittingRule | undefined =>
  rules.fittings.find((f) => f.id === id);

/**
 * The SRD's fittings, in the house rules' words where those limit one further, and the house ones
 * (docs/rules-adaptation.md, Ram Plate, Refits).
 */
export function fittingsOf(data: CwnData, rules: VehicleRules): VehicleFitting[] {
  const srd = data['vehicle-fittings'].map((f) => {
    const text = ruleOf(rules, f.id)?.text;
    return text ? { ...f, text } : f;
  });
  return [...srd, ...rules.houseFittings];
}

/** Which mount a gun needs, or null if it can't be mounted (pistols and melee weapons). */
function mountOf(
  category: string,
  encumbrance: number | null,
): 'rifle' | 'heavy' | 'vehicle' | null {
  if (category === 'vehicle') return 'vehicle';
  if (category === 'heavy') return 'heavy';
  if (category !== 'firearm') return null;
  const size = weaponSize('firearm', encumbrance);
  return size === 'pistol' ? null : size;
}

/** Whether a gun can go on a vehicle: explosives and grenade launchers can't (Refits). */
export function mountable(data: CwnData, rules: VehicleRules, id: string): boolean {
  const { guns, crewGuns } = rules.refit;
  const own = data.weapons.find((w) => w.id === id)?.category === 'vehicle';
  return own || guns.includes(id) || crewGuns.includes(id);
}

export function vehicleStats(
  data: CwnData,
  rules: VehicleRules,
  loadout: VehicleLoadout,
): VehicleStats {
  const v = data.vehicles.find((x) => x.id === loadout.model);
  if (!v) {
    return {
      name: loadout.model,
      size: null,
      speed: 0,
      armor: 0,
      immunity: 'none',
      ac: 0,
      hp: 0,
      traumaTarget: 0,
      crew: 0,
      power: 0,
      powerUsed: 0,
      mass: 0,
      massUsed: 0,
      hardpoints: 0,
      guns: 0,
      services: [],
      cost: 0,
      extrasCost: 0,
      restricted: false,
      tankDays: 0,
      ramPlate: false,
      problems: [`unknown vehicle ${loadout.model}`],
    };
  }
  const fx = modEffects(data, rules, v, loadout.mods ?? []);
  const problems: string[] = [...fx.problems];
  let armor = v.armor + fx.armor;
  let hp = v.hp + fx.hp;
  let crew = v.crew + fx.crew;
  let power = v.power + fx.power;
  const mass = v.mass + fx.mass;
  let powerUsed = 0;
  let massUsed = 0;
  let hardpoints = v.hardpoints;
  let extrasCost = 0;
  let restricted = v.restricted;
  let ramPlate = false;
  const services = new Set<string>();
  const counts = new Map<string, number>();

  const known = [...data['vehicle-fittings'], ...rules.houseFittings];
  for (const id of loadout.fittings) {
    const fitting = known.find((f) => f.id === id);
    if (!fitting) {
      problems.push(`unknown fitting ${id}`);
      continue;
    }
    const rule = ruleOf(rules, id);
    const n = (counts.get(id) ?? 0) + 1;
    counts.set(id, n);
    const max = rule?.max === 'unlimited' ? Infinity : 1;
    if (n > max) problems.push(`${fitting.name} can't go on this ${v.name} again`);
    if (!atLeast(v.size, rule?.minSize ?? fitting.minSize)) {
      problems.push(`${fitting.name} needs a bigger vehicle than a ${v.name}`);
    }
    if (rule?.maxSize && !atLeast(rule.maxSize, v.size)) {
      problems.push(`${fitting.name} needs a smaller vehicle than a ${v.name}`);
    }
    if (fitting.power < 0) power -= fitting.power;
    else powerUsed += fitting.power;
    massUsed += fitting.mass;
    extrasCost += fitting.cost;
    armor += rule?.armor ?? 0;
    if (rule?.hpPercent) hp += Math.ceil((v.hp * rule.hpPercent) / 100);
    crew += rule?.crewBySize?.[v.size] ?? 0;
    hardpoints += rule?.hardpoints ?? 0;
    if (rule?.service) services.add(rule.service);
    ramPlate ||= rule?.ramPlate === true;
  }

  if (loadout.weapons.length > hardpoints)
    problems.push(OVER.guns(v.name, hardpoints, loadout.weapons.length));
  for (const id of loadout.weapons) {
    const weapon = data.weapons.find((w) => w.id === id);
    const mount =
      weapon && weapon.cost !== null ? mountOf(weapon.category, weapon.encumbrance) : null;
    if (!weapon || !mount) {
      problems.push(`${weapon?.name ?? id} can't be mounted on a vehicle`);
      continue;
    }
    const need = rules.mounts[mount];
    if (!atLeast(v.size, need.minSize))
      problems.push(`${weapon.name} needs a bigger vehicle than a ${v.name}`);
    const only = rules.mounts.only.find((o) => o.weapon === id);
    if (only && !only.vehicles.includes(v.id))
      problems.push(`${weapon.name} can't go on a ${v.name}`);
    powerUsed += need.power;
    massUsed += need.mass;
    extrasCost += weapon.cost as number;
    restricted ||= weapon.restricted;
  }

  if (powerUsed > power) problems.push(OVER.power(v.name, power, powerUsed));
  if (massUsed > mass) problems.push(OVER.mass(v.name, mass, massUsed));
  return {
    name: v.name,
    size: v.size,
    speed: v.speed + fx.speed,
    armor: Math.max(0, armor),
    immunity: v.immunity,
    ac: v.ac + fx.ac,
    hp,
    traumaTarget: v.traumaTarget,
    crew,
    power,
    powerUsed,
    mass,
    massUsed,
    hardpoints,
    guns: loadout.weapons.length,
    services: [...services],
    cost: v.cost + extrasCost,
    extrasCost,
    restricted,
    tankDays: tankDays(fx.supplementaryTanks, rules.fuel),
    ramPlate,
    problems,
  };
}
