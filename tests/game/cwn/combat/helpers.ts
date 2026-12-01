import { freshSpellState } from '../../../../src/game/cwn/combat/setup.ts';
import type { Battle, Combatant, CombatWeapon } from '../../../../src/game/cwn/combat/types.ts';

/** The nth item, or a test failure if it isn't there. */
export function nth<T>(xs: readonly T[], i: number): T {
  const x = xs[i];
  if (x === undefined) throw new Error(`no item ${i}`);
  return x;
}

export function weapon(patch: Partial<CombatWeapon> = {}): CombatWeapon {
  return {
    id: 'heavy-pistol',
    name: 'Heavy Pistol',
    melee: false,
    hit: 1,
    damage: { count: 1, sides: 8, modifier: 0 },
    damageBonus: 0,
    shockBonus: 0,
    shock: null,
    trauma: { die: { count: 1, sides: 6, modifier: 0 }, rating: 3 },
    traumaBonus: 0,
    vsMachines: false,
    heavy: false,
    mounted: false,
    nonLethal: false,
    range: { normal: 10, max: 100 },
    twoHanded: false,
    burst: false,
    magazine: 8,
    loaded: 8,
    quickReload: false,
    ...patch,
  };
}

export function knife(patch: Partial<CombatWeapon> = {}): CombatWeapon {
  return weapon({
    id: 'knife',
    name: 'Knife',
    melee: true,
    damage: { count: 1, sides: 4, modifier: 0 },
    shock: { damage: 1, maxAc: 15 },
    range: null,
    magazine: null,
    loaded: null,
    ...patch,
  });
}

export function fighter(id: string, patch: Partial<Combatant> = {}): Combatant {
  return {
    id,
    name: id,
    side: 'party',
    kind: 'operator',
    band: 'close',
    hp: 10,
    maxHp: 10,
    soak: 0,
    rangedAc: 10,
    meleeAc: 10,
    traumaTarget: 6,
    weapons: [weapon()],
    attacksPerAction: 1,
    spareRounds: 16,
    skills: {},
    dexModifier: 0,
    alert: false,
    intDexModifier: 0,
    morale: null,
    physicalSave: 15,
    luckSave: 15,
    hasMedkit: true,
    status: 'up',
    traumatized: false,
    mortalRounds: 0,
    cover: false,
    ignoresMeleeShock: false,
    ignoresFirstShock: false,
    pistolsInMelee: false,
    pilot: null,
    autonomous: false,
    mainUsed: false,
    moveUsed: false,
    shockIgnoredThisRound: false,
    charging: false,
    totalDefense: false,
    withdrawn: false,
    armor: 0,
    immunity: 'none',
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
    hackable: false,
    hijackedBy: null,
    order: null,
    glitchedUntil: null,
    blinded: false,
    deluded: false,
    freeHack: false,
    graced: null,
    reflexes: null,
    wands: [],
    zombie: null,
    mentalSave: 15,
    evasionSave: 15,
    summon: null,
    spirit: null,
    mage: null,
    spell: freshSpellState(),
    strain: null,
    dayUses: {},
    hurtRound: null,
    ...patch,
  };
}

export function foe(id: string, patch: Partial<Combatant> = {}): Combatant {
  return fighter(id, { side: 'enemy', kind: 'npc', morale: 8, spareRounds: null, ...patch });
}

export function battle(combatants: Combatant[], patch: Partial<Battle> = {}): Battle {
  return {
    round: 1,
    turn: 'party',
    first: 'party',
    combatants,
    log: [],
    moraleChecked: { firstDeath: false, halfDown: false },
    winner: null,
    programs: [],
    access: {},
    warden: null,
    sabotaged: [],
    ...patch,
  };
}
