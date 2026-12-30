// Foe mages and summoners on their turn (Sam's calls, docs/rules-adaptation.md, Chrome Wastes
// foes): a summoner banishes the crew's spirits; a mage Dispels the crew's spells on them, then
// casts the first of its spells that reaches a target, while its Effort lasts.
import { foesOf, isUp } from './attack.ts';
import type { Action } from './actions.ts';
import { castWhyNot, type CastAction } from './casting.ts';
import { summonWhyNot } from './spirits.ts';
import type { Battle, Combatant } from './types.ts';

/** Spells the crew would want gone: Bless, Haste, Combat Precognition, a spirit's Favor. */
export const buffed = (b: Battle, { spell }: Combatant) =>
  (spell.bless ?? 0) >= b.round ||
  (spell.haste?.until ?? 0) >= b.round ||
  spell.precog ||
  spell.favor !== null;

export type FoeMagic = Extract<Action, { kind: 'banish' | 'cast' }>;

/** The magic a foe would use now, if any. */
export function magicOf(b: Battle, c: Combatant): FoeMagic | null {
  if (c.mainUsed) return null;
  const crew = foesOf(b, c).filter(isUp);
  if (c.summon) {
    for (const s of crew.filter((x) => x.spirit)) {
      const a: FoeMagic = { kind: 'banish', actor: c.id, spirit: s.id };
      if (summonWhyNot(b, c, a) === null) return a;
    }
  }
  const mage = c.mage;
  if (!mage) return null;
  for (const spell of mage.prepared) {
    const targets = spell.id === 'dispel' ? crew.filter((x) => buffed(b, x)) : crew;
    for (const t of targets) {
      const a: Extract<CastAction, { kind: 'cast' }> = {
        kind: 'cast',
        actor: c.id,
        spell: spell.id,
        target: t.id,
      };
      if (spell.id === 'compulsion') a.order = 'attack-ally';
      if (castWhyNot(b, c, a) === null) return a;
    }
  }
  return null;
}

/** The foe's magic this turn, if any: true once it has used its Main action on it. */
export function foeMagic(b: Battle, c: Combatant, tryAct: (a: Action) => boolean): boolean {
  const a = magicOf(b, c);
  return a !== null && tryAct(a);
}
