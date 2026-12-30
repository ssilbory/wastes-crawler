// The magical world's creatures as foes (Sam's calls, docs/rules-adaptation.md, Chrome Wastes
// foes): a WWN line converted by one rule (src/rules/cwn/convert.ts), with natural attacks or CWN
// weapons and armor.
import type { CwnData, CwnWeapon, Creature } from '../../../data/schemas/cwn/index.ts';
import type { Band } from '../../../rules/cwn/bands.ts';
import { convertedHp, convertedTraumaTarget, naturalTrauma } from '../../../rules/cwn/convert.ts';
import { suppressing } from '../../../rules/cwn/fire.ts';
import { base, twoHandedGun } from './setup.ts';
import type {
  Combatant,
  CombatWeapon,
  GracedKit,
  MageKit,
  PreparedSpell,
  SpiritTraits,
  SummonKit,
} from './types.ts';
import type { ChromeRules } from '../evaluate.ts';
import { spiritCombatant } from './spirits.ts';

/** A creature's attack lines: its natural attack, or the CWN weapons it carries ("Wpn"). */
function creatureWeapons(data: CwnData, c: Creature): CombatWeapon[] {
  const l = c.line;
  const line = {
    hit: l.hit,
    damageBonus: l.damageBonus,
    shockBonus: l.damageBonus,
    traumaBonus: 0,
    mounted: false,
    quickReload: false,
  };
  if (l.damage) {
    return [
      {
        ...line,
        id: 'natural',
        name: c.attack,
        melee: true,
        damage: l.damage,
        shock: l.shock,
        trauma: naturalTrauma(l.damage),
        vsMachines: false,
        heavy: false,
        nonLethal: false,
        range: null,
        twoHanded: false,
        burst: false,
        magazine: null,
        loaded: null,
      },
    ];
  }
  return c.weapons.map((id) => {
    const w = data.weapons.find((x) => x.id === id) as CwnWeapon;
    const melee = w.category === 'melee';
    return {
      ...line,
      id: w.id,
      name: w.name,
      melee,
      damage: w.damage as CombatWeapon['damage'],
      shock: melee ? w.shock : null,
      trauma: w.trauma,
      vsMachines: w.vsMachines,
      heavy: w.category === 'heavy' || w.category === 'vehicle',
      nonLethal: false,
      range: melee ? null : w.range,
      twoHanded: melee ? w.twoHanded : twoHandedGun(w),
      burst: w.burst,
      ...suppressing(w),
      magazine: w.magazine,
      loaded: w.magazine,
    };
  });
}

/** A foe mage's kit: its spells as the game plays them, at its hit dice for level. */
function foeMage(data: CwnData, rules: ChromeRules, c: Creature): MageKit | null {
  const m = c.mage;
  if (!m) return null;
  return {
    cast: m.cast,
    level: c.line.hd,
    con: 0,
    int: 0,
    shootHit: c.line.hit,
    heal: 0,
    prepared: m.spells.flatMap((id): PreparedSpell[] => {
      const spell = data.spells.find((s) => s.id === id);
      const rule = rules.magic.spells.find((r) => r.id === id);
      return spell && rule ? [{ id, name: spell.name, effort: spell.effort, rule }] : [];
    }),
    overcastTable: data.overcasting,
    dayEffort: m.effort,
    effort: m.effort,
    dayCommitted: 0,
    castThisScene: [],
    disrupt: null,
  };
}

/** A foe summoner's kit: its spirits come with it, already serving. */
function foeSummon(data: CwnData, c: Creature): SummonKit | null {
  const s = c.summoner;
  if (!s) return null;
  return {
    summon: s.summon,
    level: c.line.hd,
    designs: s.spirits,
    forms: data['spirit-forms'],
    dayEffort: s.effort,
    effort: s.effort,
    dayCommitted: 0,
    cha: 0,
    immediate: 0,
    hitDice: 0,
  };
}

/** A Graced foe's arts at work in a fight (6.3.1.1). */
function foeGraced(c: Creature): GracedKit | null {
  if (c.arts.length === 0) return null;
  const has = (id: string) => c.arts.includes(id);
  return {
    level: c.line.hd,
    pavis: has('occult-pavis'),
    spiritbane: has('spiritbane'),
    rerollRound: null,
    vitality: has('refulgent-vitality'),
    blades: [],
    conjuredRound: null,
    instinct: has('martial-instinct') ? Math.max(1, c.line.skill) : null,
    skill: null,
  };
}

/** The creature, and any spirits its summoner brings, already serving (6.2.3.1). */
export function creatureGroup(
  data: CwnData,
  rules: ChromeRules,
  c: Creature,
  index: number,
  band: Band,
  /** A boss's own id and name. */
  as: { id?: string; name?: string; boss?: boolean } = {},
): Combatant[] {
  const foe = { ...creatureCombatant(data, rules, c, index, band), ...as };
  const kit = foe.summon;
  if (!kit) return [foe];
  const spirits = kit.designs.map((d, i) =>
    spiritCombatant(d, foe, kit, `${foe.id}-spirit-${i}`, null, true, 1),
  );
  kit.hitDice = spirits.reduce((t, s) => t + (s.spirit as SpiritTraits).hitDice, 0);
  return [foe, ...spirits];
}

export function creatureCombatant(
  data: CwnData,
  rules: ChromeRules,
  c: Creature,
  index: number,
  band: Band,
): Combatant {
  const l = c.line;
  const armor = data.armor.find((a) => a.id === c.armor);
  const hp = convertedHp(l.hd, c.zombie?.undead === true);
  return {
    ...base(`${c.id}-${index}`, `${c.name} ${index + 1}`, 'enemy', 'npc', band),
    look: { from: 'creature', id: c.id },
    hp,
    maxHp: hp,
    soak: c.soak + (armor?.soak ?? 0),
    rangedAc: armor?.rangedAc ?? l.ac,
    meleeAc: armor?.meleeAc ?? l.ac,
    traumaTarget: convertedTraumaTarget(l.hd) + (armor?.traumaTargetModifier ?? 0),
    weapons: creatureWeapons(data, c),
    attacksPerAction: l.attacks,
    spareRounds: null,
    skills: { drive: l.skill },
    skillBonus: l.skill,
    dexModifier: 0,
    alert: false,
    intDexModifier: 0,
    morale: l.morale,
    physicalSave: l.save,
    mentalSave: l.save,
    evasionSave: l.save,
    luckSave: l.save,
    gunnery: l.hit,
    hasMedkit: false,
    ignoresMeleeShock: false,
    ignoresFirstShock: false,
    pistolsInMelee: false,
    pilot: null,
    autonomous: false,
    hackable: c.hackable,
    ...(c.mindless && { mindless: true }),
    zombie: c.zombie ? { ...c.zombie, frenzy: false } : null,
    mage: foeMage(data, rules, c),
    summon: foeSummon(data, c),
    graced: foeGraced(c),
  };
}
