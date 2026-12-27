// Combatants for a Chrome Wastes fight: operators from their sheets and their drones (vendor/cwn-srd/
// 2.4.5 attack rolls, 2.4.6 damage, 3.8.4 drones). Foes are in foes.ts.
import type { CwnData, CwnWeapon, Operator } from '../../../data/schemas/cwn/index.ts';
import type { Band } from '../../../rules/cwn/bands.ts';
import { CWN_UNTRAINED_ATTACK } from '../../../rules/cwn/combat.ts';
import type { DroneSheet } from '../sheet.ts';
import { hackKit } from '../hacking.ts';
import { mageKit } from '../magic.ts';
import { summonKit } from '../summoning.ts';
import { operatorSheet } from '../sheet.ts';
import type { ChromeRules } from '../evaluate.ts';
import type { Combatant, CombatWeapon, SpellState } from './types.ts';
import { ferocious, operatorWeapons, usable } from './weapon-lines.ts';
import { hasTrait } from '../race.ts';
import { armorModEffects, wornMods } from '../mod-effects.ts';
import { gracedKit, reflexKit } from './graced-setup.ts';

export { operatorWeapons, twoHandedGun, usable } from './weapon-lines.ts';

/** The ammunition operators carry and reload from: bullets (3.1.0). */
export const BULLETS = 'ammunition-per-round';
export const MEDKITS = ['kit-medkit', 'kit-cyberdoc'];

export function base(
  id: string,
  name: string,
  side: Combatant['side'],
  kind: Combatant['kind'],
  band: Band,
) {
  return {
    id,
    name,
    side,
    kind,
    band,
    status: 'up' as const,
    traumatized: false,
    mortalRounds: 0,
    cover: false,
    mainUsed: false,
    moveUsed: false,
    shockIgnoredThisRound: false,
    charging: false,
    totalDefense: false,
    withdrawn: false,
    armor: 0,
    immunity: 'none' as const,
    speed: 0,
    aboard: null,
    driving: false,
    gunnery: 0,
    mountsFired: [],
    stunt: false,
    ramPlate: false,
    frail: false,
    fixed: false,
    level: 0,
    kit: null,
    hackable: kind === 'drone' || kind === 'machine',
    hijackedBy: null,
    order: null,
    glitchedUntil: null,
    blinded: false,
    deluded: false,
    freeHack: false,
    mentalSave: 20,
    evasionSave: 20,
    summon: null,
    spirit: null,
    graced: null,
    reflexes: null,
    wands: [],
    zombie: null,
    mage: null,
    spell: freshSpellState(),
    strain: null,
    dayUses: {},
    hurtRound: null,
  };
}

export function freshSpellState(): SpellState {
  return {
    bless: null,
    curse: null,
    slow: null,
    haste: null,
    hasteAction: false,
    precog: false,
    compelled: null,
    loseMain: false,
    skipTurn: false,
    outUntil: null,
    paralyzed: false,
    immune: [],
    favor: null,
    snared: false,
    laidBy: null,
    driveBonus: 0,
    stalledUntil: null,
  };
}

export function operatorCombatant(
  data: CwnData,
  rules: ChromeRules,
  o: Operator,
  band: Band,
): Combatant {
  const sheet = operatorSheet(data, rules, o);
  const n = sheet.numbers;
  const lit = sheet.arts?.lit ?? [];
  const graced = gracedKit(data, o, lit, n.attackBonus, sheet.modifiers);
  const fierce = hasTrait(rules, o, 'ferocity');
  if (graced) graced.blades = ferocious(graced.blades, fierce);
  const count = (kind: string, ids: readonly string[]) =>
    o.inventory
      .filter((i) => i.kind === kind && ids.includes(i.id))
      .reduce((s, i) => s + i.quantity, 0);
  const closeCombatant = o.foci.some((f) => f.id === 'close-combatant');
  return {
    ...base(o.id, o.name, 'party', 'operator', band),
    hp: o.hp,
    maxHp: o.maxHp,
    soak: n.soak,
    rangedAc: n.rangedAc,
    meleeAc: n.meleeAc,
    traumaTarget: n.traumaTarget,
    weapons: ferocious(
      operatorWeapons(data, rules.mods, o, n.attackBonus, sheet.modifiers, lit),
      fierce,
    ),
    attacksPerAction: 1,
    spareRounds: count('gear', [BULLETS]),
    skills: o.skills,
    shielding: {
      brawn: Math.max(sheet.modifiers.str, sheet.modifiers.dex),
      gunfire: sheet.cyber.blocksGunfire,
    },
    level: o.level,
    kit: hackKit(data, o, sheet.modifiers.int),
    dexModifier: sheet.modifiers.dex,
    alert: o.foci.some((f) => f.id === 'alert'),
    intDexModifier: Math.max(sheet.modifiers.int, sheet.modifiers.dex),
    morale: null,
    physicalSave: n.saves.physical,
    mentalSave: n.saves.mental,
    evasionSave: n.saves.evasion,
    summon: summonKit(data, o, sheet.modifiers, rules.mods),
    luckSave: n.saves.luck,
    mage: mageKit(data, rules, o, sheet.modifiers, n.attackBonus),
    graced,
    reflexes: reflexKit(rules, o, lit),
    biomonitor: armorModEffects(rules.mods, wornMods(o)).biomonitor,
    // Outside the wastes there's no Strain carried over: only the cyber's (2.5.2).
    strain: { taken: 0, room: Math.max(0, sheet.cyber.strainMax - sheet.cyber.strain) },
    gunnery: n.attackBonus + sheet.modifiers.dex + (o.skills.shoot ?? CWN_UNTRAINED_ATTACK),
    // Arcane Skill in Heal stands in for the medkit (6.3.1.1).
    hasMedkit: count('gear', MEDKITS) > 0 || graced?.skill === 'heal',
    ignoresMeleeShock: closeCombatant,
    ignoresFirstShock: sheet.cyber.ignoresFirstShock,
    pistolsInMelee: closeCombatant,
    pilot: null,
    autonomous: false,
  };
}

/**
 * A drone in the fight (3.8.4.1): its pilot directs one gun at their own bonus and the rest fire
 * at +2; on its own (Command Deck/Kill) every gun fires at its autonomous bonus. Null if it can't
 * be flown at all.
 */
export function droneCombatant(
  data: CwnData,
  drone: DroneSheet & { hp: number },
  weapons: readonly string[],
  pilot: Combatant,
  index: number,
): Combatant | null {
  if ((!drone.canPilot && drone.autonomousAttack === null) || drone.stats.grounded) return null;
  const s = drone.stats;
  const lead = drone.autonomousAttack ?? (drone.pilotedAttack as number);
  return {
    ...base(
      `${pilot.id}-drone-${index}`,
      `${pilot.name}'s ${s.name}`,
      'party',
      'drone',
      pilot.band,
    ),
    hp: drone.hp,
    maxHp: s.hp,
    soak: 0,
    rangedAc: s.ac,
    meleeAc: s.ac,
    traumaTarget: s.traumaTarget,
    weapons: weapons
      .map((id) => data.weapons.find((x) => x.id === id))
      .filter((w): w is CwnWeapon => w !== undefined && usable(w) && w.category !== 'melee')
      .flatMap((w, i) => {
        return [
          {
            id: w.id,
            name: w.name,
            melee: false,
            hit: i === 0 ? lead : 2,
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
            twoHanded: false,
            burst: w.burst,
            magazine: w.magazine,
            loaded: w.magazine,
            quickReload: false,
          },
        ];
      }),
    attacksPerAction: 1,
    spareRounds: 0,
    skills: {},
    dexModifier: 0,
    alert: false,
    intDexModifier: 0,
    morale: null,
    physicalSave: 20,
    luckSave: 20,
    hasMedkit: false,
    ignoresMeleeShock: false,
    ignoresFirstShock: false,
    pistolsInMelee: false,
    pilot: pilot.id,
    autonomous: drone.autonomousAttack !== null,
    droneMove: s.move,
  };
}
