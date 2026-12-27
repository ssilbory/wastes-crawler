// What each spell does in a Chrome Wastes fight (vendor/cwn-srd/ 6.1.3.4 per level, no Trauma;
// 6.1.3.5 the spell list), with Sam's calls in docs/rules-adaptation.md (Chrome Wastes mages):
// area spells take in every foe in the target's band; Compulsion's command is to attack an ally
// or flee; Emotion is fear, and the afraid check Morale.
import { applySoak, cwnAttack } from '../../../rules/cwn/combat.ts';
import { cwnMoraleBreaks } from '../../../rules/cwn/core.ts';
import { roll } from '../../../rules/dice.ts';
import {
  cursePenalty,
  hasteRounds,
  healInjuryDice,
  slowDice,
  spellLevel,
} from '../../../rules/cwn/magic.ts';
import type { Rng } from '../../../rules/rng.ts';
import { pinPenalty } from './attack-numbers.ts';
import { flee, hurt, isUp, living, staysPut } from './harm.ts';
import { addStrain } from './spell-state.ts';
import { coverOf, freeSpot } from './spots.ts';
import type { Battle, Combatant, MageKit, PreparedSpell } from './types.ts';
import { magicSave } from './arts.ts';
import { fireFright } from './zombies.ts';
import { vehicleSpell } from './vehicle-spells.ts';

export interface Cast {
  b: Battle;
  rng: Rng;
  caster: Combatant;
  mage: MageKit;
  spell: PreparedSpell;
  target: Combatant;
  /** Cast with Effort for the day where the spell gives the choice. */
  day: boolean;
  order: 'attack-ally' | 'flee';
}

const dice = (rng: Rng, count: number, sides: number) =>
  roll(rng, { count, sides, modifier: 0 }).total;

/** Stun and Stunwave share their immunity. */
export const immunityOf = (spell: string) => (spell === 'stunwave' ? 'stun' : spell);

/** Spell damage: no Trauma (6.1.3.4), through Damage Soak like any other. */
function harm(b: Battle, rng: Rng, t: Combatant, amount: number, nonLethal: boolean, how: string) {
  const soaked = applySoak({ damage: amount, shock: 0 }, t.soak);
  t.soak = soaked.soakLeft;
  b.log.push(
    `${t.name} takes ${soaked.toHp} ${how}${soaked.toHp < amount ? ` (${amount - soaked.toHp} soaked)` : ''}.`,
  );
  hurt(b, rng, t, soaked.toHp, nonLethal);
}

/** The target and, for an area spell, every other foe up in its band (Sam's call). */
export function struck(c: Cast): Combatant[] {
  const area = c.spell.rule.area === 'always' || (c.spell.rule.area === 'day' && c.day);
  if (!area) return [c.target];
  return [
    c.target,
    ...c.b.combatants.filter(
      (x) =>
        x !== c.target &&
        x.side === c.target.side &&
        x.band === c.target.band &&
        isUp(x) &&
        x.aboard === null &&
        x.kind !== 'vehicle' &&
        (!c.spell.rule.mind || living(x)) &&
        !x.spell.immune.includes(immunityOf(c.spell.id)),
    ),
  ];
}

/** Blast and Blastwave: a d6 a level, a Physical save for half. */
function concussion(c: Cast, t: Combatant) {
  const rolled = dice(c.rng, spellLevel(c.mage.level), 6);
  const saved = living(t) && magicSave(c.rng, t, t.physicalSave);
  harm(c.b, c.rng, t, saved ? Math.floor(rolled / 2) : rolled, false, 'concussive damage');
}

/** Stun and Stunwave: a d6 a level, or a point a level on a Mental save; it can't kill. */
function stun(c: Cast, t: Combatant) {
  const level = spellLevel(c.mage.level);
  const saved = magicSave(c.rng, t, t.mentalSave);
  t.spell.immune.push('stun');
  harm(c.b, c.rng, t, saved ? level : dice(c.rng, level, 6), true, 'psychic damage');
}

/** Emotion, as fear: a failed Mental save forces a Morale check; those who break flee. */
function fear(c: Cast, t: Combatant) {
  if (magicSave(c.rng, t, t.mentalSave) || t.morale === null) {
    c.b.log.push(`${t.name} keeps their nerve.`);
    return;
  }
  if (cwnMoraleBreaks(c.rng, t.morale))
    c.b.log.push(
      flee(t) ? `${t.name} panics and flees.` : staysPut(t, `${t.name} is afraid, but won’t run.`),
    );
  else c.b.log.push(`${t.name} is shaken but holds.`);
}

function arson(c: Cast) {
  const t = c.target;
  const hit = cwnAttack(c.rng, {
    attackBonus: c.mage.shootHit + c.mage.cast,
    attributeModifier: 0,
    skill: 0,
    // Arson is thrown as a shot is, so a pin spoils it too.
    modifier: coverOf(c.b, null, t) + pinPenalty(c.caster),
    targetAc: t.rangedAc,
  }).hit;
  if (!hit) {
    c.b.log.push(`The flames miss ${t.name}.`);
    return;
  }
  t.spell.immune.push('arson');
  harm(c.b, c.rng, t, dice(c.rng, spellLevel(c.mage.level), 8), false, 'fire damage');
  // Zombies that fear fire flee it, or burn in a frenzy (Sam's call, 8f2).
  fireFright(c.b, c.rng, t);
}

function paralysis(c: Cast) {
  const t = c.target;
  t.spell.immune.push('paralysis');
  if (dice(c.rng, spellLevel(c.mage.level), 8) <= t.hp) {
    c.b.log.push(`${t.name} shrugs off the Paralysis.`);
    return;
  }
  if (magicSave(c.rng, t, t.mentalSave)) {
    t.spell.loseMain = true;
    c.b.log.push(`${t.name} fights the Paralysis off, but loses their next action.`);
    return;
  }
  freeSpot(t);
  t.status = 'disabled';
  t.spell.paralyzed = true;
  c.b.log.push(`${t.name} is paralyzed.`);
}

function compulsion(c: Cast) {
  const t = c.target;
  if (magicSave(c.rng, t, t.mentalSave)) {
    t.spell.immune.push('compulsion');
    c.b.log.push(`${t.name} resists the Compulsion.`);
    return;
  }
  t.spell.compelled = c.order;
  c.b.log.push(`${t.name} is compelled to ${c.order === 'flee' ? 'flee' : 'turn on their own'}.`);
}

/**
 * Dispel ends every spell on its target; if the strongest caster whose spells it bears has Cast
 * as high as the dispeller's, an opposed Int/Cast check first (6.1.3.5): ties go to that caster.
 */
function dispel(c: Cast) {
  const t = c.target;
  const s = t.spell;
  const laid = s.laidBy;
  if (laid && laid.cast >= c.mage.cast) {
    const ours = dice(c.rng, 2, 6) + c.mage.cast + c.mage.int;
    const theirs = dice(c.rng, 2, 6) + laid.cast + laid.int;
    if (ours <= theirs) {
      c.b.log.push(`The spells on ${t.name} hold against the Dispel.`);
      return;
    }
  }
  s.laidBy = null;
  if (s.paralyzed && t.status === 'disabled') t.status = 'up';
  Object.assign(s, {
    bless: null,
    curse: null,
    slow: null,
    haste: null,
    precog: false,
    compelled: null,
    paralyzed: false,
  });
  c.b.log.push(`The spells on ${t.name} unravel.`);
}

function healInjury(c: Cast) {
  const t = c.target;
  addStrain(t, 1);
  if (t.status === 'mortal') {
    t.status = 'stable';
    c.b.log.push(`${t.name} is stabilized.`);
    return;
  }
  const healed = Math.min(
    t.maxHp - t.hp,
    dice(c.rng, healInjuryDice(c.mage.level), 6) + c.mage.heal,
  );
  t.hp += healed;
  t.frail = false;
  c.b.log.push(`${t.name} is healed for ${healed}.`);
}

/** Applies the spell; its Effort, Strain to the caster, and overcasting are the caller's. */
export function applySpell(c: Cast): void {
  const { b, rng, mage, target: t } = c;
  const level = spellLevel(mage.level);
  // The strongest caster whose spells it bears, for a later Dispel.
  if (c.spell.id !== 'dispel' && (t.spell.laidBy?.cast ?? -1) < mage.cast)
    t.spell.laidBy = { cast: mage.cast, int: mage.int };
  // Sam's house vehicle spells (8g).
  if (vehicleSpell(c)) return;
  switch (c.spell.id) {
    case 'arson':
      return arson(c);
    case 'blast':
    case 'blastwave':
      return struck(c).forEach((x) => concussion(c, x));
    case 'stun':
    case 'stunwave':
      return struck(c).forEach((x) => stun(c, x));
    case 'emotion':
      return struck(c).forEach((x) => fear(c, x));
    case 'bless':
      t.spell.bless = b.round + level - 1;
      return;
    case 'curse':
      t.spell.curse = { penalty: cursePenalty(mage.level), until: b.round + level - 1 };
      return;
    case 'slow':
      t.spell.immune.push('slow');
      t.spell.slow = { until: b.round + level, dice: slowDice(mage.level) };
      return;
    case 'haste':
      t.spell.haste = { until: b.round + hasteRounds(rng) - 1, usedRound: null };
      return;
    case 'combat-precognition':
      t.spell.precog = true;
      return;
    case 'disrupt':
      mage.disrupt = level;
      return;
    case 'paralysis':
      return paralysis(c);
    case 'compulsion':
      return compulsion(c);
    case 'dispel':
      return dispel(c);
    case 'heal-injury':
      return healInjury(c);
    case 'triage':
      // Committing Effort for the day spares the patient the Strain.
      if (!c.day) addStrain(t, 1);
      t.status = 'stable';
      b.log.push(`${t.name} is stabilized.`);
  }
}
