// Casting in a Chrome Wastes fight (vendor/cwn-srd/ 6.1.1 committing Effort, 6.1.3.2 casting,
// 6.1.3.3 overcasting, 6.1.3.5 the spells' limits), with Sam's calls in docs/rules-adaptation.md
// (Chrome Wastes mages): any band is in sight; touch spells reach any ally, as first aid does;
// passengers can cast, drivers can't.
import { hasteStrain, overcast } from '../../../rules/cwn/magic.ts';
import type { Rng } from '../../../rules/rng.ts';
import { hired, isUp, living } from './harm.ts';
import { addStrain, canStrain, forceStrain } from './spell-state.ts';
import { applySpell, immunityOf } from './spell-effects.ts';
import { biostabilize } from './gear-actions.ts';
import { freeSpot } from './spots.ts';
import type { Battle, Combatant, MageKit, PreparedSpell } from './types.ts';

export type CastAction =
  | {
      kind: 'cast';
      actor: string;
      spell: string;
      target: string;
      /** Overcast it: no Effort, a roll on the table after (6.1.3.3). */
      overcast?: boolean;
      /** Commit Effort for the day where the spell offers it (Emotion's wider fear, Triage). */
      day?: boolean;
      /** Compulsion's command. */
      order?: 'attack-ally' | 'flee';
    }
  | { kind: 'hasten'; actor: string };

export const isCastAction = (a: { kind: string }): a is CastAction =>
  a.kind === 'cast' || a.kind === 'hasten';

const get = (b: Battle, id: string) => b.combatants.find((c) => c.id === id);
type Cast = Extract<CastAction, { kind: 'cast' }>;

/** 6.1.1: how long the spell holds its Effort: Stun past the first in a fight takes the day's. */
export function commitment(mage: MageKit, spell: PreparedSpell, a: Cast): 'none' | 'scene' | 'day' {
  if (spell.effort.length === 1) return spell.effort[0] as 'none' | 'scene' | 'day';
  if (spell.id === 'stun' && mage.castThisScene.includes('stun')) return 'day';
  return a.day ? 'day' : 'scene';
}

/** Blast past the first in a fight, and every Blastwave, cost the caster a point of Strain. */
function casterStrain(mage: MageKit, spell: PreparedSpell): number {
  if (spell.id === 'blastwave') return 1;
  return spell.id === 'blast' && mage.castThisScene.includes('blast') ? 1 : 0;
}

const ONCE_A_FIGHT = ['blastwave', 'stunwave'];

export function targetProblem(
  actor: Combatant,
  spell: PreparedSpell,
  t: Combatant | undefined,
  a: Cast,
): string | null {
  const rule = spell.rule;
  if (!t) return 'no such target';
  if (rule.target === 'self') return t === actor ? null : 'it can only be cast on the caster';
  // House vehicle spells (8g) take a vehicle, of the foe's or the caster's side.
  if (rule.vehicle) {
    if (t.kind !== 'vehicle' || !isUp(t)) return 'cast it at a vehicle';
    return (rule.target === 'foe') === (t.side === actor.side)
      ? `cast it at ${rule.target === 'foe' ? 'a foe' : 'your own'} vehicle`
      : null;
  }
  if (t.kind === 'vehicle') return 'not on a vehicle';
  // Inside a vehicle, only those aboard the same one are in reach.
  if (t.aboard !== null && t.aboard !== actor.aboard) return 'inside a vehicle';
  if (t.spell.immune.includes(immunityOf(spell.id)))
    return `${t.name} can't be hit by it again this fight`;
  if (rule.target === 'foe' && (t.side === actor.side || !isUp(t))) return 'cast it at a foe';
  if (rule.target === 'ally') {
    if (t.side !== actor.side || (t.kind !== 'operator' && !hired(t))) return 'cast it on the crew';
    if (spell.id === 'triage') {
      if (t.status !== 'mortal') return 'no one dying there';
      return a.day || canStrain(t, 1) ? null : 'too much Strain: commit the day';
    }
    if (spell.id === 'heal-injury') {
      if (t.status !== 'up' && t.status !== 'mortal') return 'beyond its help';
      if (!canStrain(t, 1)) return `${t.name} can't bear more System Strain`;
      return null;
    }
    if (!isUp(t)) return 'they can’t act';
  }
  if (rule.target === 'any' && !isUp(t) && !t.spell.paralyzed) return 'no spells to end there';
  if (rule.mind && !living(t)) return 'it has no mind to touch';
  return null;
}

/** Why the cast (or Haste's extra action) can't be made now, or null. */
export function castWhyNot(b: Battle, actor: Combatant, a: CastAction): string | null {
  if (a.kind === 'hasten') {
    const h = actor.spell.haste;
    if (!h || h.until < b.round) return 'not Hasted';
    if (h.usedRound === b.round) return 'Haste’s extra action is spent this round';
    if (!actor.mainUsed) return 'take the Main action first';
    return canStrain(actor, hasteStrain(actor.dayUses.haste ?? 0))
      ? null
      : 'too much System Strain';
  }
  const mage = actor.mage;
  if (!mage) return 'no spells to cast';
  const spell = mage.prepared.find((s) => s.id === a.spell);
  if (!spell) return 'that spell isn’t prepared';
  if (actor.mainUsed) return 'the Main action is spent';
  if (actor.spell.hasteAction) return 'Haste’s extra action can’t cast';
  if (actor.hurtRound === b.round) return 'too hurt this round to cast';
  if (ONCE_A_FIGHT.includes(spell.id) && mage.castThisScene.includes(spell.id) && !a.overcast)
    return 'once a fight, unless overcast';
  if (!a.overcast && commitment(mage, spell, a) !== 'none' && mage.effort < 1)
    return 'no Effort left';
  if (!canStrain(actor, casterStrain(mage, spell))) return 'too much System Strain';
  return targetProblem(actor, spell, get(b, a.target), a);
}

/** 6.1.3.3: the roll after an overcast spell, and what it does to the caster. */
function overcastFallout(b: Battle, rng: Rng, c: Combatant, mage: MageKit, day: boolean) {
  const r = overcast(rng, mage.overcastTable, { cast: mage.cast, con: mage.con, day });
  b.log.push(`${c.name} overcasts (${r.total}): ${r.text}.`);
  if (r.outcome === 'death') {
    c.status = 'dead';
    return;
  }
  if (r.outcome === 'mortal') {
    c.hp = 0;
    c.status = 'mortal';
    c.mortalRounds = 0;
    c.fellRound = b.round;
    biostabilize(b, rng, c);
    return;
  }
  if (!forceStrain(b, c, r.strain)) return;
  // A minute is ten rounds.
  if (r.outcome === 'unconscious') {
    c.status = 'down';
    c.spell.outUntil = b.round + 10;
  }
  if (r.outcome === 'stunned') c.spell.skipTurn = true;
  if (r.outcome === 'lose-main') c.spell.loseMain = true;
}

/** Casts the spell (or takes Haste's extra action). The caller has checked castWhyNot. */
export function castAct(b: Battle, rng: Rng, actor: Combatant, a: CastAction): void {
  if (a.kind === 'hasten') {
    const used = actor.dayUses.haste ?? 0;
    addStrain(actor, hasteStrain(used));
    actor.dayUses = { ...actor.dayUses, haste: used + 1 };
    (actor.spell.haste as { usedRound: number | null }).usedRound = b.round;
    actor.mainUsed = false;
    actor.spell.hasteAction = true;
    b.log.push(`${actor.name} moves in a Hasted blur.`);
    return;
  }
  const mage = actor.mage as MageKit;
  const spell = mage.prepared.find((s) => s.id === a.spell) as PreparedSpell;
  const target = get(b, a.target) as Combatant;
  const commit = commitment(mage, spell, a);
  actor.mainUsed = true;
  if (!a.overcast && commit !== 'none') {
    mage.effort -= 1;
    if (commit === 'day') mage.dayCommitted += 1;
  }
  addStrain(actor, casterStrain(mage, spell));
  mage.castThisScene.push(spell.id);
  b.log.push(`${actor.name} casts ${spell.name}${target === actor ? '' : ` at ${target.name}`}.`);
  applySpell({
    b,
    rng,
    caster: actor,
    mage,
    spell,
    target,
    day: commit === 'day',
    order: a.order ?? 'flee',
  });
  if (a.overcast) overcastFallout(b, rng, actor, mage, commit === 'day');
  if (!isUp(actor)) freeSpot(actor);
}
