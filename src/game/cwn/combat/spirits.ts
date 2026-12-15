// Spirits in a Chrome Wastes fight (vendor/cwn-srd/ 6.2.3.2 immediate summoning, 6.2.4 dispelling,
// 6.2.5 what spirits can and can't do, 6.2.7 manifestations), with Sam's calls in
// docs/rules-adaptation.md (Chrome Wastes summoners).
import type { SpiritDesign, SpiritForm } from '../../../data/schemas/cwn/index.ts';
import { immediateCost, spiritStats, VIOLENT_TRAUMA } from '../../../rules/cwn/summoning.ts';
import type { Rng } from '../../../rules/rng.ts';
import { isUp } from './harm.ts';
import { base } from './setup.ts';
import type { Battle, Combatant, CombatWeapon, SpiritTraits, SummonKit } from './types.ts';
import { magicSave } from './arts.ts';
import { banishAct, banishWhyNot, type BanishAction } from './banish.ts';
import { possess } from './possession.ts';

/**
 * A spirit as a combatant, beside its summoner: its form's numbers, its powers, and (with Violent
 * Will) its attacks. It ignores Morale (6.2.5); hp carries a ritual spirit's wounds.
 */
export function spiritCombatant(
  design: SpiritDesign,
  summoner: Combatant,
  kit: SummonKit,
  id: string,
  hp: number | null,
  ritual: boolean,
  readyRound: number,
): Combatant {
  const form = formIn(kit, design);
  const s = spiritStats(form, design.powers, kit.level, kit.summon);
  const weapons: CombatWeapon[] = s.attacks.map((a) => ({
    id: a.melee ? 'spirit-claws' : 'spirit-bolt',
    name: a.name,
    melee: a.melee,
    hit: a.hit,
    damage: a.damage,
    damageBonus: a.damageBonus,
    shockBonus: 0,
    shock: a.shock,
    trauma: VIOLENT_TRAUMA,
    traumaBonus: 0,
    vsMachines: false,
    // A house road form's attacks harm vehicles as heavy weapons do (8g).
    heavy: form.road === true,
    mounted: false,
    nonLethal: false,
    range: a.melee ? null : { normal: 100, max: 100 },
    twoHanded: false,
    burst: false,
    magazine: null,
    loaded: null,
    quickReload: false,
  }));
  const spirit: Combatant = {
    ...base(id, `${summoner.name}'s ${design.name} spirit`, summoner.side, 'spirit', summoner.band),
    hp: hp ?? s.hp,
    maxHp: s.hp,
    soak: 0,
    rangedAc: s.ac,
    meleeAc: s.ac,
    // Flesh of Clay: no Traumatic Hits.
    traumaTarget: s.traumaTarget ?? 99,
    weapons,
    attacksPerAction: 1,
    spareRounds: null,
    skills: {},
    dexModifier: 0,
    alert: false,
    intDexModifier: 0,
    morale: null,
    physicalSave: s.save,
    mentalSave: s.save,
    evasionSave: s.save,
    luckSave: s.save,
    hasMedkit: false,
    ignoresMeleeShock: false,
    ignoresFirstShock: false,
    pistolsInMelee: false,
    pilot: null,
    autonomous: true,
    hackable: false,
    spirit: {
      summoner: summoner.id,
      ritual,
      hitDice: s.hitDice,
      form: s.physical ? 'physical' : 'spirit',
      powers: [...design.powers],
      level: kit.level,
      readyRound,
      uses: {},
      misleadRound: null,
      aura: s.aura,
    },
  };
  // A machine spirit rides inside its summoner's vehicle (8g).
  possess(spirit, summoner);
  return spirit;
}

export type SummonAction =
  | { kind: 'summon'; actor: string; design: string }
  | { kind: 'dispel-spirit'; actor: string; spirit: string }
  | BanishAction;

export const isSummonAction = (a: { kind: string }): a is SummonAction =>
  a.kind === 'summon' || a.kind === 'dispel-spirit' || a.kind === 'banish';

/** A design's manifestation (6.2.7). */
export const formIn = (kit: SummonKit, design: SpiritDesign): SpiritForm =>
  kit.forms.find((f) => f.id === design.form) as SpiritForm;

const get = (b: Battle, id: string) => b.combatants.find((c) => c.id === id);

/** 6.2.3.2: a design's cost now, with the fight's earlier immediate summonings added. */
export const costNow = (kit: SummonKit, design: SpiritDesign): number =>
  immediateCost(design.powers.length, kit.summon, kit.immediate);

/** Why the summoning or dispelling can't be done now, or null. */
export function summonWhyNot(b: Battle, actor: Combatant, a: SummonAction): string | null {
  const kit = actor.summon;
  if (!kit) return 'no spirits to call';
  if (actor.mainUsed) return 'the Main action is spent';
  if (a.kind === 'banish') return banishWhyNot(b, actor, a);
  if (a.kind === 'dispel-spirit') {
    const s = get(b, a.spirit);
    return s?.spirit?.summoner === actor.id && isUp(s) ? null : 'no spirit of theirs there';
  }
  const design = kit.designs.find((d) => d.id === a.design);
  if (!design) return 'no such design';
  const form = formIn(kit, design);
  if (kit.level < form.minLevel) return `${form.name} needs level ${form.minLevel}`;
  if (kit.hitDice + form.hitDice > kit.level) return 'too many hit dice of spirits already';
  return kit.effort < costNow(kit, design) ? 'not enough Summoner Effort' : null;
}

/** Summons the spirit beside its summoner, or sends one back (6.2.3.2, 6.2.4). */
export function summonAct(b: Battle, rng: Rng, actor: Combatant, a: SummonAction): void {
  if (a.kind === 'banish') return banishAct(b, rng, actor, a);
  const kit = actor.summon as SummonKit;
  actor.mainUsed = true;
  if (a.kind === 'dispel-spirit') {
    const s = get(b, a.spirit) as Combatant;
    s.status = 'destroyed';
    // Only spirits can be dispelled.
    kit.hitDice -= (s.spirit as SpiritTraits).hitDice;
    b.log.push(`${actor.name} dispels ${s.name}.`);
    return;
  }
  const design = kit.designs.find((d) => d.id === a.design) as SpiritDesign;
  const cost = costNow(kit, design);
  kit.effort -= cost;
  kit.dayCommitted += cost;
  kit.immediate += 1;
  const n = b.combatants.filter((c) => c.spirit?.summoner === actor.id).length;
  const s = spiritCombatant(
    design,
    actor,
    kit,
    `${actor.id}-called-${n}`,
    null,
    false,
    b.round + 1,
  );
  kit.hitDice += (s.spirit as SpiritTraits).hitDice;
  b.combatants.push(s);
  b.log.push(`${actor.name} calls up ${s.name}.`);
}

/** Dead or run off; a downed foe is as good as dead, with no one to stabilize it (Sam's call). */
const lost = (c: Combatant) =>
  c.side === 'enemy' ? !isUp(c) : c.status === 'dead' || c.status === 'fled';

/** 6.2.3: spirits vanish when their summoner dies, or runs from the fight (Sam's call). */
export function releaseSpirits(b: Battle): void {
  for (const owner of b.combatants.filter(lost)) {
    const own = b.combatants.filter((c) => c.spirit?.summoner === owner.id && isUp(c));
    const [first, ...more] = own;
    if (!first) continue;
    // A spirit that only left the fight is back with the crew after it (spiritsAfterFight).
    for (const s of own) s.status = owner.status === 'fled' ? 'fled' : 'destroyed';
    b.log.push(
      more.length > 0
        ? `${owner.name}’s spirits fade with their summoner.`
        : `${first.name} fades with its summoner.`,
    );
  }
}

/**
 * Mislead (Sam's call): once a round a spirit with it turns a foe moving in on the crew back a
 * band, on a failed Mental save. True if the move is turned.
 */
export function misled(b: Battle, rng: Rng, mover: Combatant): boolean {
  const s = b.combatants.find(
    (c) =>
      c.side !== mover.side &&
      isUp(c) &&
      c.spirit?.powers.includes('mislead') &&
      c.spirit.misleadRound !== b.round,
  );
  if (!s?.spirit) return false;
  s.spirit.misleadRound = b.round;
  if (magicSave(rng, mover, mover.mentalSave)) return false;
  b.log.push(`${s.name} leads ${mover.name} astray.`);
  return true;
}
