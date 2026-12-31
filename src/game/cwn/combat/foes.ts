// Foes for a Chrome Wastes fight, and passengers and guards on the crew's side: SRD stat blocks
// (vendor/cwn-srd/ 5.3.0 to 5.6.0) and rogue machines, feral drones fighting on their own
// (3.8.4.1; Sam's call).
import type {
  CwnData,
  CwnWeapon,
  DroneRules,
  Guard,
  Machine,
  Npc,
  Passenger,
} from '../../../data/schemas/cwn/index.ts';
import type { Band } from '../../../rules/cwn/bands.ts';
import { autonomousAttackBonus } from '../../../rules/cwn/drones.ts';
import { suppressing } from '../../../rules/cwn/fire.ts';
import { NPC_STRAIN_MAX } from '../../../rules/cwn/injury.ts';
import { droneStats } from '../drones.ts';
import { base, twoHandedGun } from './setup.ts';
import type { Combatant, CombatWeapon } from './types.ts';

/** The SRD weapon an NPC's weapon line names ("Modded Heavy Pistol" is a Heavy Pistol). */
export function npcWeaponRecord(data: CwnData, name: string): CwnWeapon | undefined {
  const plain = name.replace(/^Modded /, '').toLowerCase();
  return data.weapons.find((w) => w.name.toLowerCase() === plain);
}

/** An SRD stat block as a foe (5.3.0 to 5.6.0); damage on its weapon lines already has bonuses. */
export function npcCombatant(data: CwnData, npc: Npc, index: number, band: Band): Combatant {
  const linked = npc.traits.some((t) => t.name.startsWith('Gunlink'));
  const weapons: CombatWeapon[] = npc.weapons
    .filter((w) => !/grenade|frag/i.test(w.name))
    .map((w) => {
      const record = npcWeaponRecord(data, w.name);
      const melee = !record || record.category === 'melee';
      return {
        id: record?.id ?? w.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        name: w.name,
        melee,
        hit: melee ? npc.meleeAttack : (npc.rangedAttack ?? npc.meleeAttack),
        damage: w.damage,
        damageBonus: 0,
        shockBonus: 0,
        shock: melee ? (w.shock ?? npc.shock) : null,
        trauma: w.trauma,
        traumaBonus: 0,
        vsMachines: record?.vsMachines ?? false,
        heavy: record?.category === 'heavy' || record?.category === 'vehicle',
        mounted: false,
        nonLethal: w.nonLethal,
        range: melee ? null : (record as CwnWeapon).range,
        twoHanded: record ? twoHandedGun(record) : false,
        burst: w.burst,
        ...(record && suppressing(record)),
        magazine: w.magazine,
        loaded: w.magazine,
        quickReload: record?.quickReload ?? false,
        ...(linked && record?.category === 'firearm' && { gunlink: true }),
      };
    });
  return {
    ...base(`${npc.id}-${index}`, `${npc.name} ${index + 1}`, 'enemy', 'npc', band),
    look: { from: 'npc', id: npc.id },
    hp: npc.hp,
    maxHp: npc.hp,
    soak: npc.soak,
    rangedAc: npc.rangedAc,
    meleeAc: npc.meleeAc,
    traumaTarget: npc.traumaTarget,
    weapons,
    attacksPerAction: npc.attacks,
    spareRounds: null,
    // An NPC's skill bonus covers driving, for those who drive (2.3.2).
    skills: { drive: npc.skill },
    skillBonus: npc.skill,
    dexModifier: 0,
    alert: false,
    intDexModifier: 0,
    morale: npc.morale,
    physicalSave: npc.save,
    mentalSave: npc.save,
    evasionSave: npc.save,
    luckSave: npc.save,
    gunnery: npc.rangedAttack ?? npc.meleeAttack,
    hasMedkit: false,
    ignoresMeleeShock: false,
    ignoresFirstShock: false,
    pistolsInMelee: false,
    pilot: null,
    autonomous: false,
  };
}

/** A gun as the SRD lists it, at the hit bonus of whoever fires it. */
const gunLine = (w: CwnWeapon, hit: number): CombatWeapon => ({
  id: w.id,
  name: w.name,
  melee: false,
  hit,
  damage: w.damage as CombatWeapon['damage'],
  damageBonus: 0,
  shockBonus: 0,
  shock: null,
  trauma: w.trauma,
  traumaBonus: 0,
  vsMachines: w.vsMachines,
  heavy: w.category === 'heavy' || w.category === 'vehicle',
  mounted: false,
  nonLethal: w.nonLethal,
  range: w.range,
  twoHanded: twoHandedGun(w),
  burst: w.burst,
  ...suppressing(w),
  magazine: w.magazine,
  loaded: w.magazine,
  quickReload: w.quickReload,
});

/**
 * A foe with a heavy weapon besides its own (Sam's call: Vehicle raids), at its bonus to shoot, or
 * to attack if it has no other. It's dug in, so fires from a rest, at the weapon's full numbers
 * (vendor/cwn-srd/ 3.4.4 "¶").
 */
export const withHeavyWeapon = (foe: Combatant, weapon: CwnWeapon): Combatant => ({
  ...foe,
  weapons: [gunLine(weapon, foe.gunnery), ...foe.weapons],
});

/**
 * An NPC riding with the crew: unarmed, and, being named, mortally wounded at 0 HP like an operator
 * (2.5.1.1). Their skill bonus is for getting clear of a vehicle (2.3.2).
 */
export function passengerCombatant(
  data: CwnData,
  npc: Npc,
  p: Pick<Passenger, 'id' | 'name' | 'hp'>,
  band: Band,
): Combatant {
  return {
    ...npcCombatant(data, npc, 0, band),
    id: p.id,
    name: p.name,
    hp: p.hp,
    side: 'party',
    kind: 'passenger',
    weapons: [],
    morale: null,
    skills: { exert: npc.skill },
  };
}

/**
 * A hired guard: their stat block, as hurt and strained as they are. Their skill bonus is for
 * getting clear of a vehicle (2.3.2), never for driving one.
 */
export function guardCombatant(
  data: CwnData,
  npc: Npc,
  g: Pick<Guard, 'id' | 'name' | 'hp' | 'strain' | 'dayUses'>,
  band: Band,
): Combatant {
  return {
    ...npcCombatant(data, npc, 0, band),
    id: g.id,
    name: g.name,
    hp: g.hp,
    side: 'party',
    skills: { exert: npc.skill },
    strain: { taken: 0, room: Math.max(0, NPC_STRAIN_MAX - g.strain) },
    dayUses: { ...g.dayUses },
  };
}

/** A machine's own melee attack (Sam's call: a feral roach's bite): lethal, no Shock or Trauma. */
function machineMelee(melee: NonNullable<Machine['melee']>, hit: number): CombatWeapon {
  return {
    id: melee.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name: melee.name,
    melee: true,
    hit,
    damage: melee.damage,
    damageBonus: 0,
    shockBonus: 0,
    shock: null,
    trauma: null,
    traumaBonus: 0,
    vsMachines: false,
    heavy: false,
    mounted: false,
    nonLethal: false,
    range: null,
    twoHanded: false,
    burst: false,
    magazine: null,
    loaded: null,
    quickReload: false,
  };
}

/**
 * A rogue machine as a foe: a drone's stat line, guns, and any melee attack of its own, used on its
 * own at its autonomous bonus (3.8.4.1, +2, more with Improved Targeting Logic at Drive-1). It
 * checks Morale only if it has a score (Sam's call; 5.2.0, breaking on 2d6 at or over it).
 */
export function machineCombatant(
  data: CwnData,
  drones: DroneRules,
  machine: Machine,
  index: number,
  band: Band,
): Combatant {
  const stats = droneStats(data, drones, {
    model: machine.drone,
    fittings: machine.fittings,
    weapons: machine.weapons,
  });
  const hit = autonomousAttackBonus(stats.targetingLogic, 1, null);
  return {
    ...base(`${machine.id}-${index}`, `${machine.name} ${index + 1}`, 'enemy', 'machine', band),
    look: { from: 'machine', id: machine.id },
    hp: stats.hp,
    maxHp: stats.hp,
    soak: 0,
    rangedAc: stats.ac,
    meleeAc: stats.ac,
    traumaTarget: stats.traumaTarget,
    weapons: [
      ...machine.weapons
        .map((id) => data.weapons.find((w) => w.id === id) as CwnWeapon)
        .map((w) => ({ ...gunLine(w, hit), twoHanded: false, quickReload: false })),
      ...(machine.melee ? [machineMelee(machine.melee, hit)] : []),
    ],
    attacksPerAction: 1,
    spareRounds: null,
    skills: {},
    dexModifier: 0,
    alert: false,
    intDexModifier: 0,
    morale: machine.morale ?? null,
    physicalSave: 20,
    luckSave: 20,
    hasMedkit: false,
    ignoresMeleeShock: false,
    ignoresFirstShock: false,
    pistolsInMelee: false,
    pilot: null,
    autonomous: true,
    droneMove: stats.move,
  };
}
