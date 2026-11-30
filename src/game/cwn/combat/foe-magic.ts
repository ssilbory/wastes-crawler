// Foe mages and summoners on their turn (Sam's calls, docs/rules-adaptation.md, Chrome Wastes
// foes): a summoner banishes the crew's spirits; a mage Dispels the crew's spells on them, then
// casts the first of its spells that reaches a target, while its Effort lasts.
import { isUp } from './harm.ts';
import type { Action } from './actions.ts';
import { castWhyNot, type CastAction } from './casting.ts';
import { summonWhyNot } from './spirits.ts';
import type { Battle, Combatant } from './types.ts';

/** Spells the crew would want gone: Bless, Haste, Combat Precognition, a spirit's Favor. */
const buffed = (c: Combatant) =>
  c.spell.bless !== null || c.spell.haste !== null || c.spell.precog || c.spell.favor !== null;

/** The foe's magic this turn, if any: true once it has used its Main action on it. */
export function foeMagic(b: Battle, c: Combatant, tryAct: (a: Action) => boolean): boolean {
  if (c.mainUsed) return false;
  const crew = b.combatants.filter((x) => x.side !== c.side && isUp(x));
  if (c.summon) {
    for (const s of crew.filter((x) => x.spirit)) {
      const a: Action = { kind: 'banish', actor: c.id, spirit: s.id };
      if (summonWhyNot(b, c, a) === null && tryAct(a)) return true;
    }
  }
  const mage = c.mage;
  if (!mage) return false;
  for (const spell of mage.prepared) {
    const targets = spell.id === 'dispel' ? crew.filter(buffed) : crew;
    for (const t of targets) {
      const a: CastAction = { kind: 'cast', actor: c.id, spell: spell.id, target: t.id };
      const order = spell.id === 'compulsion' ? { order: 'attack-ally' as const } : {};
      if (castWhyNot(b, c, { ...a, ...order }) === null && tryAct({ ...a, ...order })) return true;
    }
  }
  return false;
}
