// An operator's attack lines (vendor/cwn-srd/ 2.4.5 attack rolls, 2.4.6 damage, 3.4.3 unarmed
// attacks), with weapon mods (3.4.5) and the Graced's Hand of Doom and Blades of Will (6.3.1.1).
import type { Attribute } from '../../../data/schemas/index.ts';
import type {
  CwnData,
  CwnWeapon,
  FittedMod,
  ModRules,
  Operator,
  OperatorItem,
} from '../../../data/schemas/cwn/index.ts';
import { CWN_UNTRAINED_ATTACK } from '../../../rules/cwn/combat.ts';
import { weaponSize } from '../../../rules/cwn/drones.ts';
import { suppressing } from '../../../rules/cwn/fire.ts';
import { HAND_OF_DOOM, levelThird } from '../../../rules/cwn/graced.ts';
import {
  stopped,
  targetingHit,
  weaponModEffects,
  workingCyber,
  type WeaponModEffects,
} from '../mod-effects.ts';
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

/** Modded weapons go by this prefix and their serial: each a line of its own. */
export const MODDED_WEAPON = 'mod:';

const modded = (i: OperatorItem) => (i.mods ?? []).length > 0;

/** A line with its mods' effects: bonuses, magazine, Heavy Sabot, Stun Rounds (3.4.5). */
function withMods(l: CombatWeapon, fx: WeaponModEffects): CombatWeapon {
  const half = (n: number) => Math.max(1, Math.floor(n / 2));
  const out: CombatWeapon = {
    ...l,
    hit: l.hit + fx.hit,
    damageBonus: l.damageBonus + fx.damage,
    shockBonus: l.shockBonus + fx.shock,
    magazine: l.magazine === null ? null : l.magazine * fx.magazineTimes,
    loaded: l.loaded === null ? null : l.loaded * fx.magazineTimes,
    vsMachines: l.vsMachines || fx.vsMachines,
  };
  if (fx.toxin.damage > 0 || fx.toxin.shock > 0) out.toxin = fx.toxin;
  if (fx.shockBurst) out.shockBurst = fx.shockBurst;
  if (fx.heat) out.heat = fx.heat;
  if (!fx.stun || !l.range) return out;
  return {
    ...out,
    range: { normal: half(l.range.normal), max: half(l.range.max) },
    trauma: null,
    nonLethal: true,
  };
}

/**
 * An operator's weapons, unarmed attack included, with their sheet's bonuses (2.4.5, 2.4.6). Each
 * modded weapon is a line of its own, gone once a mod on it goes a week unkept (2.8.3).
 */
export function operatorWeapons(
  data: CwnData,
  mods: ModRules,
  o: Operator,
  attackBonus: number,
  modifiers: Record<Attribute, number>,
  arts: readonly string[] = [],
): CombatWeapon[] {
  const unarmed = data.weapons.find((w) => w.id === 'unarmed-attack') as CwnWeapon;
  const weapons = o.inventory.filter((i) => i.kind === 'weapon');
  const carried = data.weapons.filter(
    (w) => usable(w) && weapons.some((i) => i.id === w.id && !modded(i)),
  );
  const line = lineMaker(o, attackBonus, modifiers);
  const cyber = workingCyber(o);
  const aimed = targetingHit(mods, o);
  const fitted = (l: CombatWeapon, i?: OperatorItem) =>
    withMods(l, weaponModEffects(mods, i?.mods, cyber, l.melee ? 0 : aimed));
  const own = weapons.flatMap((i) => {
    const w = data.weapons.find((x) => x.id === i.id && usable(x));
    if (!modded(i) || !w || stopped(i.mods)) return [];
    const names = (i.mods as FittedMod[]).map(
      (m) => data['weapon-mods'].find((x) => x.id === m.id)?.name ?? m.id,
    );
    const l = fitted(line(w), i);
    const id = `${MODDED_WEAPON}${i.serial as string}`;
    return [{ ...l, id, name: `${w.name} (${names.join(', ')})` }];
  });
  const fist = line(unarmed);
  return [
    ...carried.map((w) => fitted(line(w))),
    ...own,
    arts.includes('hand-of-doom') ? handOfDoom(fist, o.level) : fist,
  ];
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
  const linked = workingCyber(o).includes('gunlink');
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
      ...suppressing(w),
      magazine: w.magazine,
      loaded: w.magazine,
      quickReload: w.quickReload,
      ...(linked && w.category === 'firearm' && { gunlink: true }),
    };
  };
}
