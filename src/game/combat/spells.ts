// Spells and arts in combat, from data/content/combat-magic.json (each entry's mechanics follow its
// SRD text in vendor/wwn-srd/4.0 Magic and Spellcasting/, including 4.6.0's Smite the Dead, and
// 1.5.7/1.5.9/1.5.10 arts). Slots and Effort as in 4.2.0; strain casting from docs/rules-adaptation.md.
import { payment, reportSpell } from './reports.ts';
import { spellWard } from '../character/rods.ts';
import type { CombatMagic } from '../../data/schemas/index.ts';
import { roll } from '../../rules/dice.ts';
import { strainCastCost } from '../../rules/magic.ts';
import type { SaveType } from '../../rules/saves.ts';
import { payFor } from '../../rules/spell-points.ts';
import { addStrain } from '../../rules/strain.ts';
import { harm, say } from './damage.ts';
import { save } from './saves.ts';
import { isUp } from './targeting.ts';
import { artEffect, counterSpell, retainsSpell } from './arts.ts';
import { elementalistEffect } from './elementalist.ts';
import { healingFails, necromancerEffect } from './necromancer.ts';
import { takeHealingStrain } from './healing-strain.ts';
import * as hardcore from './hardcore.ts';
import { sanctuaryEffect } from './sanctuary.ts';
import { highMagicEffect, type Resists } from './high-magic.ts';
import { blast } from './blast.ts';
import { spellLevel } from './spell-level.ts';
import type { Battle, CasterState, Combatant } from './types.ts';
import { swiftHealingDice } from '../../rules/beastmaster.ts';
import { bless } from './blessing.ts';
import { overcastFallout } from './overcasting.ts';
import { canUse, combatMagic, freeUse, hasEffort, magicName } from './spell-use.ts';

export { canUse, combatMagic, magicName } from './spell-use.ts';

/** A target's save, which Inexorable Effect can make the target reroll once per scene. */
function enemySave(
  b: Battle,
  actor: Combatant,
  target: Combatant,
  type: SaveType,
  base = 0,
): boolean {
  // Warding armor and a Readied Rod of Warding help against spells (Devices; Abilities).
  const modifier = base + spellWard(b.data, target.character);
  let ok = save(b, target, type, modifier).success;
  const c = actor.caster as CasterState;
  // Master of Bones: the undead save twice and take the worse (1.5.14).
  if (ok && target.tags.has('undead') && c.arts.includes('master-of-bones'))
    ok = save(b, target, type, modifier).success;
  if (ok && hasEffort(c, 'inexorable-effect') && !c.usedThisScene.has('inexorable-effect')) {
    c.effortUsed += 1;
    c.effortDay += 1;
    c.usedThisScene.add('inexorable-effect');
    ok = save(b, target, type, modifier).success;
    say(b, `${actor.name} forces ${target.name} to resist again.`);
  }
  return ok;
}

function pay(b: Battle, actor: Combatant, m: CombatMagic, strain: boolean): void {
  const c = actor.caster as CasterState;
  if (m.source === 'art') {
    if (freeUse(c, m)) return;
    c.effortUsed += 1;
    if (m.effort === 'day') c.effortDay += 1;
  } else if (strain) {
    if (actor.strain && !b.hardcore.noStrainCasting)
      actor.strain = addStrain(
        actor.strain,
        strainCastCost(spellLevel(b, m.id)),
        'strain-cast',
      ).state;
  } else if (!retainsSpell(b, actor)) Object.assign(c, payFor(c, spellLevel(b, m.id)));
}

/** Healing that revives the Mortally Wounded and adds System Strain, unless it is refused. */
export function restore(b: Battle, target: Combatant, amount: number, strain: number): void {
  if (healingFails(b, target) || !takeHealingStrain(b, target, strain)) return;
  const healed = Math.max(0, amount);
  if (target.status === 'dying' || target.status === 'stable') {
    target.status = 'active';
    target.hp = Math.min(target.maxHp, healed);
  } else target.hp = Math.min(target.maxHp, target.hp + healed);
  say(b, `${target.name} is healed for ${healed}.`);
}

/** The highest tier the level reaches (the first, below them all). */
function tierAt<T extends { level: number }>(tiers: readonly T[], level: number): T {
  return tiers.reduce((best, t) => (t.level <= level ? t : best));
}

export function castMagic(
  b: Battle,
  actor: Combatant,
  id: string,
  targetId: string | undefined,
  row: number | undefined,
  strain = false,
  held?: 'scroll' | 'charge',
): boolean {
  const m = combatMagic(b, id);
  if (!m || !canUse(b, actor, m, strain, targetId)) return false;
  const c = actor.caster as CasterState;
  const target = b.combatants.find((x) => x.id === targetId);
  const cost = payment(actor, c, held);
  pay(b, actor, m, strain);
  hardcore.payHealerStrain(b, actor, m.effect.kind);
  c.usedThisScene.add(m.limit === 'target-scene' ? `${m.id}:${targetId ?? ''}` : m.id);
  const title = magicName(b, m.id);
  say(b, `${actor.name} ${m.source === 'art' ? 'uses' : 'casts'} ${title}.`);
  if (m.source !== 'spell' || !counterSpell(b, actor)) {
    hardcore.noteHealed(b, m.effect.kind, targetId);
    reportSpell(
      b,
      actor,
      title,
      cost,
      (t, type, mod) => enemySave(b, actor, t, type, mod),
      (resists, direct) => resolveMagic(b, actor, m, target, row, resists, direct),
    );
  }
  if (strain && m.source === 'spell' && b.hardcore.noStrainCasting)
    overcastFallout(b, actor, spellLevel(b, id));
  return true;
}

function resolveMagic(
  b: Battle,
  actor: Combatant,
  m: CombatMagic,
  target: Combatant | undefined,
  row: number | undefined,
  resists: Resists,
  direct: Resists,
): void {
  const c = actor.caster as CasterState;
  const e = m.effect;
  switch (e.kind) {
    case 'damage': {
      if (!target) return;
      const dice = { ...e.perLevel, count: e.perLevel.count * c.level };
      let total = roll(b.rng, dice).total;
      const average = (dice.count * (dice.sides + 1)) / 2 + dice.modifier;
      if (total < average && hasEffort(c, 'empowered-sorcery')) {
        c.effortUsed += 1;
        c.effortDay += 1;
        total = Math.max(total, roll(b.rng, dice).total);
      }
      if (target.kind === 'monster' && target.hitDice <= e.slayHitDice) {
        harm(b, target, target.hp);
        return;
      }
      harm(b, target, resists(target, e.save) ? Math.floor(total / 2) : total);
      return;
    }
    case 'sleep':
      for (const t of b.combatants) {
        if (
          t.side !== actor.side &&
          t.row === row &&
          isUp(t) &&
          !t.tags.has('unliving') &&
          t.hitDice <= e.maxHitDice
        ) {
          t.status = 'asleep';
          say(b, `${t.name} falls asleep.`);
        }
      }
      return;
    case 'blind':
      if (target) target.blindRounds = resists(target, e.save) ? 1 : Number.POSITIVE_INFINITY;
      return;
    case 'ward':
      if (target) target.wardRounds = Math.ceil(c.level / 2);
      return;
    case 'enthrall':
      if (target && !resists(target, e.save, -(actor.skills[e.penaltySkill] ?? 0))) {
        target.status = 'out';
        target.spellbound = true;
        say(b, `${target.name} is enthralled and stops fighting.`);
      }
      return;
    case 'blast':
      if (target) blast(b, actor, e, target, c.level);
      return;
    case 'ac-bonus': {
      // Pavis of Elements on the caster, Ward of the Turning Wind on any ally; they don't combine.
      const warded = target ?? actor;
      warded.acBonus = Math.max(warded.acBonus, e.amount);
      return;
    }
    case 'smite': {
      const dice = { ...e.perLevel, count: e.perLevel.count * c.level };
      for (const t of b.combatants.filter(
        (x) => x.side !== actor.side && x.row === row && isUp(x) && x.tags.has(e.requiresTag),
      )) {
        if (t.hitDice <= c.level && !resists(t, e.save)) {
          say(b, `${t.name} is destroyed.`);
          harm(b, t, t.hp);
        } else harm(b, t, roll(b.rng, dice).total);
      }
      return;
    }
    case 'ac-floor':
      actor.acFloor = e.base + Math.floor(c.level / 2);
      return;
    case 'heal':
      if (target) {
        const amount = roll(b.rng, tierAt(e.tiers, c.level).dice).total;
        restore(b, target, amount, hardcore.healingStrain(b, target, e.strain));
      }
      return;
    case 'touch-heal': {
      if (!target) return;
      const empowered = c.arts.includes('empowered-healer') ? c.level : 0;
      const dice = roll(b.rng, e.dice).total;
      const amount = dice + (actor.skills[e.skill] ?? 0) + empowered;
      restore(b, target, amount, hardcore.healingStrain(b, target, e.strain));
      return;
    }
    case 'companion-heal':
      if (target) restore(b, target, roll(b.rng, swiftHealingDice(actor.hitDice)).total, 0);
      return;
    case 'repose':
      if (target && !target.tags.has('unliving')) target.reposePenalty = actor.skills[e.skill] ?? 0;
      return;
    case 'bless':
      bless(b, actor, tierAt(e.tiers, c.level).bonus, c.level);
      return;
    case 'turn': {
      let budget = roll(b.rng, e.dice).total + c.level;
      const foes = b.combatants
        .filter(
          (x) =>
            x.side !== actor.side &&
            isUp(x) &&
            e.tags.some((tag) => x.tags.has(tag)) &&
            x.hitDice <= 2 * c.level,
        )
        .sort((x, y) => x.hitDice - y.hitDice);
      for (const t of foes) {
        if (t.hitDice > budget) continue;
        budget -= t.hitDice;
        if (resists(t, e.save)) continue;
        t.status = 'out';
        t.spellbound = true;
        say(b, `${t.name} cowers.`);
      }
      return;
    }
    case 'wrath':
      if (target) target.wrath = { until: b.round + 1, bonus: roll(b.rng, e.dice).total + c.level };
      return;
    case 'stun':
      if (
        target &&
        (target.kind === 'pc' || target.tags.has(e.requiresTag)) &&
        !resists(target, e.save)
      ) {
        target.stunned = true;
      }
      return;
    default:
      if (!artEffect(b, actor, e, target, direct)) {
        if (!highMagicEffect(b, actor, e, target, row, resists, direct))
          if (!elementalistEffect(b, actor, e, target, row, resists))
            if (!sanctuaryEffect(b, actor, e, target))
              necromancerEffect(b, actor, e, target, row, resists);
      }
      return;
  }
}
