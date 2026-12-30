// Combatants from saved characters, with every sheet value folded in; the defaults every
// combatant starts from. SRD monsters are built in monster-combatant.ts.
import type { Ability, Character } from '../../data/schemas/index.ts';
import { killingBlowBonus } from '../../rules/combat.ts';
import { coldFleshAc } from '../../rules/necromancer.ts';
import { characterLevel } from '../../rules/progression.ts';
import { classOption } from '../character/class-step.ts';
import type { GameData } from '../character/context.ts';
import { characterSheet } from '../character/derived.ts';
import { activeEffects } from '../character/equipment.ts';
import { armorFreeArts } from '../character/magic.ts';
import { ammoFor, carriesAmmo } from '../character/ammo.ts';
import { findItem } from '../character/items.ts';
import { raisedMarks } from '../character/raised-marks.ts';
import type { Attack, Combatant } from './types.ts';

export function base(
  id: string,
  name: string,
): Omit<Combatant, 'side' | 'kind' | 'hp' | 'maxHp' | 'ac' | 'attacks' | 'saves' | 'hitDice'> {
  return {
    id,
    name,
    row: 0,
    column: 0,
    group: 0,
    attacksPerRound: 1,
    modifiers: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
    skills: {},
    healModifier: 0,
    hasHealKit: false,
    tags: new Set(),
    morale: 12,
    instinct: 0,
    move: 30,
    skillBonus: 0,
    mind: 'sapient',
    surrendered: false,
    charm: null,
    charmSave: null,
    gazed: false,
    carries: null,
    rose: false,
    regenerate: 0,
    webs: null,
    webbed: 0,
    selfHeal: null,
    blink: false,
    hug: null,
    heldBy: null,
    followUp: null,
    turnHits: [],
    shield: false,
    towerShield: false,
    meleeShockImmune: false,
    selfStabilize: false,
    lastStand: false,
    lastStandUsed: false,
    rangedInMelee: null,
    shot: [],
    initiativeBonus: 0,
    actsFirst: false,
    veteransLuck: false,
    blessed: 0,
    caster: null,
    strain: null,
    status: 'active',
    frail: false,
    fellRound: 0,
    totalDefense: false,
    shieldUsed: false,
    stunned: false,
    instinctive: false,
    blindRounds: 0,
    wardRounds: 0,
    acBonus: 0,
    noncombatant: false,
    routine: null,
    volley: null,
    forcedAttack: null,
    breath: null,
    breathLeft: 0,
    heldRounds: 0,
    resist: null,
    actsLast: false,
    acFloor: 0,
    acInput: null,
    wrath: null,
    character: null,
    reposePenalty: 0,
    seesInDark: false,
    sanctified: false,
    sapient: false,
    rootedRounds: 0,
    flyingRounds: 0,
    nextHitBonus: 0,
    harvestRound: 0,
    shockCap: null,
    poisonImmune: false,
    touchless: false,
    ailmentSave: 0,
    diseaseImmune: false,
    poisoned: false,
    venom: 0,
    drained: 0,
    caught: null,
    ailPenalty: 0,
    pact: null,
    mantle: null,
    echo: null,
    torment: null,
    spellbound: false,
    petrified: false,
    returnsRound: 0,
    berserk: false,
    revives: null,
    subdues: false,
    summoned: null,
    servant: false,
    flame: 0,
    edge: null,
    stone: 0,
    misted: false,
    form: null,
    vitality: null,
    enfeebledUntil: 0,
    compelled: 0,
    deathlessUntil: 0,
    mergedWith: null,
    doomedUntil: 0,
    amber: false,
    fleet: false,
    finalDeath: false,
    rider: null,
    steedGuard: false,
    monster: null,
    beast: false,
    companion: null,
    bound: null,
    canBind: false,
    waiting: null,
    beastWard: false,
    mobJustice: false,
    provoked: false,
  };
}

/** A PC with every sheet value, focus effect, and class ability folded in, in `form` if any. */
/**
 * What a character's spells and arts go off at: their levels in every casting class added
 * together (Sam's call, docs/rules-adaptation.md, Class switching). The SRD has no class switching,
 * so its "character level" is the one casting class's level.
 */
export const casterLevelOf = (data: GameData, c: Character): number =>
  Object.entries(c.classes.levels)
    .filter(([cls]) => classOption(data, cls)?.mage)
    .reduce((sum, [, l]) => sum + l, 0);

export function pcCombatant(
  data: GameData,
  c: Character,
  id = c.id,
  form: number | null = null,
): Combatant {
  const sheet = characterSheet(c, data, form);
  const level = characterLevel(c.classes);
  const effects = activeEffects(data, c.foci);
  const marks = raisedMarks(data, c);
  const abilities = new Set(
    Object.entries(c.classes.levels)
      .filter(([, l]) => l >= 1)
      .flatMap(([cls]) => classOption(data, cls)?.abilities ?? []),
  );
  const kb = abilities.has('killing-blow') ? killingBlowBonus(level) : 0;
  const traitsOf = (lineId: string) => {
    const item = findItem(data, lineId);
    return item?.kind === 'weapon' ? item.weapon.traits : [];
  };
  // A bow, crossbow, or hurlant with no ammo carried can't shoot (Ammo).
  const ammoOf = (a: (typeof sheet.equipment.attacks)[number]) =>
    a.mode === 'ranged' ? ammoFor(data, a.id) : null;
  const shootable = sheet.equipment.attacks.filter((a) => {
    const ammo = ammoOf(a);
    return ammo === null || carriesAmmo(c, ammo);
  });
  const attacks: Attack[] = shootable.map((a) => {
    const traits = traitsOf(a.id);
    const ammo = ammoOf(a);
    return {
      id: a.id,
      name: a.name,
      mode: a.mode,
      hit: a.hit,
      damage: a.damage,
      damageBonus: a.damageBonus + kb,
      shock: a.shock ? { damage: a.shock.damage + kb, maxAc: a.shock.maxAc } : null,
      reach: traits.includes('long'),
      twoHanded: traits.includes('two-handed'),
      blunt: data.content.equipmentRules.bluntWeapons.includes(a.id),
      onHit: null,
      // Character loading keeps abilities to real ones.
      magic: a.ability
        ? (data.content.forging.abilities.find((x) => x.id === a.ability) as Ability).effect
        : null,
      ...(ammo ? { ammo } : {}),
    };
  });
  const worn = c.inventory.filter((e) => e.location === 'worn').map((e) => findItem(data, e.id));
  const shields = worn.filter((i) => i?.kind === 'shield');
  const ranged = effects.flatMap((e) => (e.kind === 'ranged-in-melee' ? [e.modifier] : []));
  const init = effects.flatMap((e) => (e.kind === 'initiative' ? [e] : []));
  const magic = sheet.magic;
  const casterLevel = casterLevelOf(data, c);
  return {
    ...base(id, c.name),
    side: 'party',
    kind: 'pc',
    hp: c.hp.current,
    maxHp: c.hp.max,
    ac: sheet.equipment.armorClass,
    acInput: sheet.equipment.armorClassInput,
    attacks,
    saves: sheet.saves,
    hitDice: level,
    modifiers: sheet.modifiers,
    skills: { ...c.skills },
    healModifier: Math.max(sheet.modifiers.dex, sheet.modifiers.int),
    hasHealKit: c.inventory.some((e) => e.id === 'healers-pouch'),
    shield: shields.length > 0,
    towerShield: shields.some((i) => i?.kind === 'shield' && i.shield.cover),
    meleeShockImmune: effects.some((e) => e.kind === 'melee-shock-immune'),
    selfStabilize: effects.some((e) => e.kind === 'self-stabilize'),
    lastStand: effects.some((e) => e.kind === 'last-stand'),
    rangedInMelee: ranged.length > 0 ? Math.max(...ranged) : null,
    initiativeBonus: Math.max(0, ...init.map((e) => e.bonus)),
    actsFirst: init.some((e) => e.actsFirst),
    veteransLuck: abilities.has('veterans-luck'),
    caster: magic
      ? {
          level: casterLevel,
          effortMax: Math.max(0, magic.effort),
          effortUsed: 0,
          effortDay: 0,
          spellsLeft: magic.slots.spellsCast,
          pointsLeft: magic.slots.spellPoints,
          prepared: [...c.spells.prepared],
          known: [...c.spells.known],
          arts: [...c.arts],
          magicSkill: c.skills.magic ?? 0,
          castModifier: Math.max(sheet.modifiers.int, sheet.modifiers.cha),
          canCast: magic.canCast,
          armorFree: armorFreeArts(data, c.classes, c.arts),
          uses: {},
          castLock: 0,
          usedThisScene: new Set(),
        }
      : null,
    strain: { strain: c.strain.value, max: sheet.strainMax, broken: c.strain.broken },
    status: c.hp.current > 0 ? 'active' : 'dead',
    sapient: true,
    character: c,
    form,
    // Cold Flesh: Shock of 2 at most, and a natural AC of 12 plus half the level (1.5.14).
    ...(c.arts.includes('cold-flesh') ? { shockCap: 2, acFloor: coldFleshAc(level) } : {}),
    // Unaging and the Poisoner at level 2: immune to poisons (1.5.14, 1.6.0); and the Half-Dead
    // at level 2 (Phase 20).
    poisonImmune:
      c.arts.includes('unaging') ||
      c.foci.some((f) => f.id === 'poisoner' && f.level >= 2) ||
      marks.ailmentImmune,
    touchless: marks.touchless,
    ailmentSave: marks.ailmentSave,
    diseaseImmune: marks.ailmentImmune,
  };
}
