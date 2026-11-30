// An operator's attack lines (vendor/cwn-srd/ 2.4.5 attack rolls, 2.4.6 damage, 3.4.3 unarmed
// attacks), with the Graced's Hand of Doom and Blades of Will (6.3.1.1).
import type { Attribute } from '../../../data/schemas/index.ts';
import type { CwnData, CwnWeapon, Operator } from '../../../data/schemas/cwn/index.ts';
import { CWN_UNTRAINED_ATTACK } from '../../../rules/cwn/combat.ts';
import { weaponSize } from '../../../rules/cwn/drones.ts';
import { HAND_OF_DOOM, levelThird } from '../../../rules/cwn/graced.ts';
import type { CombatWeapon } from './types.ts';

/** Blades of Will's conjured weapons go by this id prefix: magic, they touch spirit forms. */
export const BLADE = 'blade:';
export const isBlade = (w: { id: string }) => w.id.startsWith(BLADE);
/** An orc's Ferocity (8f1): +1 damage and Shock with melee and unarmed attacks. */
export function ferocious(lines: CombatWeapon[], on: boolean): CombatWeapon[] {
  if (!on) return lines;
  return lines.map((l) =>
    l.melee ? { ...l, damageBonus: l.damageBonus + 1, shockBonus: l.shockBonus + 1 } : l,
  );
}

/** Linked magic weapons go by this prefix and their stash uid. */
export const MAGIC_WEAPON = 'magic:';
/** Conjured blades and magic weapons are magic: they touch Spirit Forms (6.2.7). */
export const isMagicWeapon = (w: { id: string }) => isBlade(w) || w.id.startsWith(MAGIC_WEAPON);

/** A linked magic weapon: its base weapon's line, with its bonus to hit and damage. */
export function magicWeaponLine(
  data: CwnData,
  o: Operator,
  attackBonus: number,
  modifiers: Record<Attribute, number>,
  item: { base: string; bonus: number; name: string },
  uid: string,
): CombatWeapon | null {
  const w = data.weapons.find((x) => x.id === item.base);
  if (!w || !usable(w)) return null;
  const l = lineMaker(o, attackBonus, modifiers)(w);
  return {
    ...l,
    id: `${MAGIC_WEAPON}${uid}`,
    name: item.name,
    hit: l.hit + item.bonus,
    damageBonus: l.damageBonus + item.bonus,
  };
}

/** Grenades and other weapons without plain damage wait for area attacks. */
export function usable(w: CwnWeapon): boolean {
  return w.damage !== null && !w.id.startsWith('grenade');
}

export const twoHandedGun = (w: CwnWeapon): boolean =>
  w.category === 'heavy' ||
  w.category === 'vehicle' ||
  weaponSize(w.category, w.encumbrance) !== 'pistol';

/** An operator's weapons, unarmed attack included, with their sheet's bonuses (2.4.5, 2.4.6). */
export function operatorWeapons(
  data: CwnData,
  o: Operator,
  attackBonus: number,
  modifiers: Record<Attribute, number>,
  arts: readonly string[] = [],
): CombatWeapon[] {
  const unarmed = data.weapons.find((w) => w.id === 'unarmed-attack') as CwnWeapon;
  const carried = data.weapons.filter(
    (w) => usable(w) && o.inventory.some((i) => i.kind === 'weapon' && i.id === w.id),
  );
  const line = lineMaker(o, attackBonus, modifiers);
  const fist = line(unarmed);
  return [...carried.map(line), arts.includes('hand-of-doom') ? handOfDoom(fist, o.level) : fist];
}

/**
 * Hand of Doom: bare hands as hard as steel, 1d10 and Shock 2/15, lethal with a 1d8 Trauma Die at
 * x3, and the level over three to hit, damage, and Shock (6.3.1.1).
 */
function handOfDoom(fist: CombatWeapon, level: number): CombatWeapon {
  const third = levelThird(level);
  return {
    ...fist,
    name: 'Hand of Doom',
    hit: fist.hit + third,
    damage: { ...HAND_OF_DOOM.damage },
    damageBonus: fist.damageBonus + third,
    shockBonus: fist.shockBonus + third,
    shock: { ...HAND_OF_DOOM.shock },
    trauma: { die: { ...HAND_OF_DOOM.trauma.die }, rating: HAND_OF_DOOM.trauma.rating },
    nonLethal: false,
  };
}

/** Blades of Will: any melee weapon there is, conjured with the level over three to hit, damage, and Shock. */
export function bladeLines(
  data: CwnData,
  o: Operator,
  attackBonus: number,
  modifiers: Record<Attribute, number>,
): CombatWeapon[] {
  const third = levelThird(o.level);
  const line = lineMaker(o, attackBonus, modifiers);
  return data.weapons
    .filter((w) => usable(w) && w.category === 'melee' && w.id !== 'unarmed-attack')
    .map((w) => {
      const l = line(w);
      return {
        ...l,
        id: `${BLADE}${w.id}`,
        name: `${w.name} of will`,
        hit: l.hit + third,
        damageBonus: l.damageBonus + third,
        shockBonus: l.shockBonus + third,
      };
    });
}

/** One weapon's line, with the operator's skills, Edges, and foci. */
function lineMaker(
  o: Operator,
  attackBonus: number,
  modifiers: Record<Attribute, number>,
): (w: CwnWeapon) => CombatWeapon {
  const has = (focus: string) => o.foci.some((f) => f.id === focus);
  const killing = o.edges.includes('killing-blow') ? Math.ceil(o.level / 2) : 0;
  const skill = (id: string): number | null => o.skills[id] ?? null;
  return (w) => {
    const melee = w.category === 'melee';
    const s = skill(w.id === 'unarmed-attack' ? 'punch' : melee ? 'stab' : 'shoot');
    const attr = w.attributes.length ? Math.max(...w.attributes.map((a) => modifiers[a])) : 0;
    const punch = w.id === 'unarmed-attack' ? Math.max(0, s ?? 0) : 0;
    const armsmaster =
      melee && w.id !== 'unarmed-attack' && has('armsmaster') ? (skill('stab') ?? 0) : 0;
    const deadeye = !melee && has('deadeye') ? (skill('shoot') ?? 0) : 0;
    return {
      id: w.id,
      name: w.name,
      melee,
      hit: attackBonus + attr + (s ?? CWN_UNTRAINED_ATTACK),
      damage: w.damage as CombatWeapon['damage'],
      damageBonus: attr + punch + killing + armsmaster + deadeye,
      shockBonus: attr + killing + armsmaster,
      shock: w.shock,
      trauma: w.trauma,
      traumaBonus: killing > 0 ? 1 : 0,
      vsMachines: w.vsMachines,
      heavy: w.category === 'heavy' || w.category === 'vehicle',
      mounted: false,
      nonLethal: w.nonLethal,
      range: melee ? null : w.range,
      twoHanded: melee ? w.twoHanded : twoHandedGun(w),
      burst: w.burst,
      magazine: w.magazine,
      loaded: w.magazine,
      quickReload: w.quickReload,
    };
  };
}
