// Vehicles in a Chrome Wastes road fight (vendor/cwn-srd/ 2.4.8 Vehicle Combat, 3.9.3 Vehicle
// Weapons): a vehicle as a combatant, its mounted guns, and ramming.
import type { CwnData, CwnWeapon } from '../../../data/schemas/cwn/index.ts';
import { applySoak, rollTrauma } from '../../../rules/cwn/combat.ts';
import { cwnSave, cwnSkillCheck } from '../../../rules/cwn/core.ts';
import type { Rng } from '../../../rules/rng.ts';
import type { VehicleStats } from '../vehicles.ts';
import { hurt } from './harm.ts';
import { ramDamage } from '../../../rules/cwn/vehicles.ts';
import { driverOf } from './attack.ts';
import { artCheck } from './arts.ts';
import { recordBlow } from './events.ts';
import { GHOST_SPEED, possessed } from './possession.ts';
import { base } from './setup.ts';
import type { Battle, Combatant, CombatWeapon } from './types.ts';

/** A vehicle and its mounted guns; a gunner aboard brings the attack bonus (3.9.3). */
export function vehicleCombatant(
  data: CwnData,
  stats: VehicleStats,
  weapons: readonly string[],
  hp: number,
  id: string,
  name: string,
  side: Combatant['side'],
): Combatant {
  return {
    ...base(id, name, side, 'vehicle', 'close'),
    hp,
    maxHp: stats.hp,
    soak: 0,
    rangedAc: stats.ac,
    meleeAc: stats.ac,
    traumaTarget: stats.traumaTarget,
    armor: stats.armor,
    immunity: stats.immunity,
    speed: stats.speed,
    ramPlate: stats.ramPlate,
    weapons: weapons.flatMap((wid) => {
      const w = data.weapons.find((x) => x.id === wid) as CwnWeapon;
      // A grenade launcher has no damage of its own (3.4.4), so one on an old rig can't fire.
      if (!w.damage) return [];
      const mount: CombatWeapon = {
        id: w.id,
        name: w.name,
        melee: false,
        hit: 0,
        damage: w.damage,
        damageBonus: 0,
        shockBonus: 0,
        shock: null,
        trauma: w.trauma,
        traumaBonus: 0,
        vsMachines: w.vsMachines,
        heavy: w.category === 'heavy' || w.category === 'vehicle',
        mounted: true,
        nonLethal: w.nonLethal,
        range: w.range,
        twoHanded: false,
        burst: w.burst,
        magazine: w.magazine,
        loaded: w.magazine,
        quickReload: false,
      };
      return mount;
    }),
    attacksPerAction: 1,
    spareRounds: null,
    skills: {},
    dexModifier: 0,
    alert: false,
    intDexModifier: 0,
    morale: null,
    physicalSave: 20,
    luckSave: 20,
    hasMedkit: false,
    ignoresMeleeShock: true,
    ignoresFirstShock: false,
    pistolsInMelee: false,
    pilot: null,
    autonomous: false,
  };
}

/** Puts people aboard a vehicle, the first at the wheel. */
export function board(vehicle: Combatant, people: readonly Combatant[]): void {
  people.forEach((p, i) => {
    p.aboard = vehicle.id;
    p.band = vehicle.band;
    p.driving = i === 0;
  });
}

/** 2.4.8.4: a driver's opposed Dex/Drive check, with the vehicle's Speed (3.9.0). */
export function driveCheck(
  b: Battle,
  rng: Rng,
  driver: Combatant | undefined,
  vehicle: Combatant,
): number {
  if (!driver) return -Infinity;
  // Sure Wheel and Road Curse ride on the vehicle; a machine spirit adds to its Speed (8g).
  return cwnSkillCheck(
    rng,
    driver.skills.drive ?? null,
    driver.dexModifier + artCheck(driver, 'drive') + vehicle.spell.driveBonus,
    0,
    vehicle.speed + (possessed(b, vehicle.id) ? GHOST_SPEED : 0),
  ).score;
}

/**
 * 2.4.8.4 Ramming: opposed driving checks. If the rammer wins, each vehicle takes the other's
 * maximum hit points as damage, less its own Armor; a Ram Plate halves the rammer's share (Sam's
 * call). On a loss or tie, nothing happens.
 */
export function ram(b: Battle, rng: Rng, driver: Combatant, target: Combatant): void {
  const mine = b.combatants.find((c) => c.id === driver.aboard) as Combatant;
  if (target.kind !== 'vehicle') {
    runOver(b, rng, driver, mine, target);
    return;
  }
  const theirs = driveCheck(b, rng, driverOf(b, target.id), target);
  const ours = driveCheck(b, rng, driver, mine);
  if (ours <= theirs) {
    recordBlow(b, 'miss', driver, target);
    b.log.push(`${driver.name} tries to ram ${target.name} and misses.`);
    return;
  }
  b.log.push(`${driver.name} rams ${target.name}!`);
  const toThem = ramDamage(mine.maxHp, target.armor, false);
  const toUs = ramDamage(target.maxHp, mine.armor, mine.ramPlate);
  recordBlow(b, toThem > 0 ? 'hit' : 'turned', driver, target, toThem);
  recordBlow(b, toUs > 0 ? 'hit' : 'turned', target, mine, toUs);
  hurt(b, rng, target, toThem, false);
  hurt(b, rng, mine, toUs, false);
}

/** 2.4.8.4: a foe on foot can outmaneuver the driver or make an Evasion save. */
function runOver(
  b: Battle,
  rng: Rng,
  driver: Combatant,
  vehicle: Combatant,
  target: Combatant,
): void {
  // 2.3.2: an NPC's general Skill bonus is stored as Drive for opposed driving checks.
  const exert = target.skills.exert ?? (target.kind === 'npc' ? target.skills.drive : null);
  const theirs = cwnSkillCheck(
    rng,
    exert ?? null,
    target.dexModifier + artCheck(target, 'exert'),
    0,
  );
  const ours = cwnSkillCheck(
    rng,
    driver.skills.drive ?? null,
    driver.dexModifier + artCheck(driver, 'drive') + vehicle.spell.driveBonus,
    0,
  );
  if (ours.score <= theirs.score || cwnSave(rng, target.evasionSave).success) {
    recordBlow(b, 'miss', driver, target);
    b.log.push(`${target.name} gets clear of ${vehicle.name}.`);
    return;
  }
  const trauma = { die: { count: 1, sides: 12, modifier: 0 }, rating: 3 };
  const { traumatic } = rollTrauma(rng, trauma, target.traumaTarget);
  const damage = vehicle.maxHp * (traumatic ? trauma.rating : 1);
  const soaked = applySoak({ damage, shock: 0 }, target.soak);
  target.soak = soaked.soakLeft;
  if (traumatic) target.traumatized = true;
  recordBlow(b, soaked.toHp > 0 ? 'hit' : 'turned', driver, target, soaked.toHp);
  b.log.push(
    `${driver.name} runs over ${target.name} for ${soaked.toHp}${traumatic ? ' (Traumatic Hit)' : ''}.`,
  );
  hurt(b, rng, target, soaked.toHp, false);
}
