// Whether a caster can use a spell or art now, on a target (spells.ts casts it); SRD citations as
// in spells.ts.
import type { CombatMagic } from '../../data/schemas/index.ts';
import { gameSpells } from '../../data/spells.ts';
import { inTouch } from '../../rules/formation.ts';
import { canPay } from '../../rules/spell-points.ts';
import { bearsHealing, onlySpellsHeal } from './healing-strain.ts';
import * as hardcore from './hardcore.ts';
import { donorFor } from './sanctuary.ts';
import { spellLevel } from './spell-level.ts';
import type { Battle, CasterState, Combatant } from './types.ts';

export function combatMagic(b: Battle, id: string): CombatMagic | undefined {
  return b.data.content.combatMagic.find((m) => m.id === id);
}

export const magicName = (b: Battle, id: string) =>
  [...gameSpells(b.data.srd, b.data.content), ...b.data.srd.arts].find((x) => x.id === id)?.name ??
  id;

export function hasEffort(c: CasterState, art: string): boolean {
  return c.arts.includes(art) && c.effortUsed < c.effortMax;
}

/** Healing Touch costs nothing once active this scene, or ever with Facile Healer (1.5.9.1). */
export const freeUse = (c: CasterState, m: CombatMagic) =>
  m.effort === 'activate' && (c.usedThisScene.has(m.id) || c.arts.includes('facile-healer'));

/**
 * Healing Touch reaches only the slots beside and directly ahead while the fight goes on; Far
 * Healer reaches anyone, and once the fight is over the Healer can walk to whoever needs them.
 */
const touchReaches = (b: Battle, actor: Combatant, t: Combatant) =>
  b.outcome !== null ||
  b.escaped ||
  actor.caster?.arts.includes('far-healer') === true ||
  inTouch(actor, t);

/** The Long Amber Moment never freezes its caster; Conjunct the Vital Viscera needs a giver. */
function fitsTarget(b: Battle, actor: Combatant, m: CombatMagic, id?: string): boolean {
  const t = b.combatants.find((x) => x.id === id);
  if (!t) return true;
  if (hardcore.healedEnough(b, m.effect.kind, t.id)) return false;
  if (m.source === 'art' && onlySpellsHeal(t, m.effect.kind)) return false;
  if (m.effect.kind === 'amber') return t !== actor;
  // Swift Healing tends only the Beastmaster's own companion (1.5.4).
  if (m.effect.kind === 'companion-heal' && t.companion?.master !== actor.id) return false;
  // Healing the target couldn't bear is never offered (SRD 2.5.2).
  // With Healer strain, a Healer healing themselves bears both costs at once.
  if (m.effect.kind === 'heal')
    return bearsHealing(t, hardcore.strainOn(b, actor, t, m.effect.kind, m.effect.strain));
  // Healing Touch finds no life to mend in the Half-Dead (Phase 20).
  if (m.effect.kind === 'touch-heal')
    return (
      !t.touchless &&
      touchReaches(b, actor, t) &&
      bearsHealing(t, hardcore.strainOn(b, actor, t, m.effect.kind, m.effect.strain))
    );
  return m.effect.kind !== 'conjunct' || donorFor(b, t) !== null;
}

/** Whether the caster can use this spell or art now, on this target. */
export function canUse(
  b: Battle,
  actor: Combatant,
  m: CombatMagic,
  strain = false,
  target?: string,
): boolean {
  const c = actor.caster;
  if (!c || !(c.canCast || (m.source === 'art' && c.armorFree.includes(m.id)))) return false;
  // Retain Sorcery's stress and Swift Casting's spell hold off other spells (Phase 15).
  if (m.source === 'spell' && c.castLock >= b.round) return false;
  // Deluge of Hell can't be cast indoors (4.4.0).
  if (m.effect.kind === 'burst' && m.effect.outdoorsOnly && b.indoors) return false;
  if (m.limit === 'scene' && c.usedThisScene.has(m.id)) return false;
  if (m.limit === 'target-scene' && c.usedThisScene.has(`${m.id}:${target ?? ''}`)) return false;
  if (!hardcore.healerBears(b, actor, m.effect.kind) || !fitsTarget(b, actor, m, target))
    return false;
  if (m.source === 'art')
    return (freeUse(c, m) ? c.arts.includes(m.id) : hasEffort(c, m.id)) && m.target !== 'none';
  if (strain) {
    if (b.hardcore.noStrainCasting)
      return (
        actor.kind === 'pc' &&
        actor.status === 'active' &&
        actor.strain !== null &&
        !actor.strain.broken &&
        c.prepared.includes(m.id) &&
        !canPay(c, spellLevel(b, m.id))
      );
    const s = actor.strain;
    return (
      c.known.includes(m.id) && s !== null && !s.broken && s.strain + spellLevel(b, m.id) <= s.max
    );
  }
  return c.prepared.includes(m.id) && canPay(c, spellLevel(b, m.id));
}
