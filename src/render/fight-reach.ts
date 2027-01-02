// Who the acting combatant can strike right now (docs/presentation-plan.md, V3): each foe its
// weapons reach, in melee or only at range, read from the same targeting the attacks use
// (src/game/combat/targeting.ts, the Formation rules in docs/rules-adaptation.md). Read-only.
import { inMelee, isUp, targets, usable, wardedFrom } from '../game/combat/targeting.ts';
import type { Attack, Battle, Combatant } from '../game/combat/types.ts';

export type Reach = 'melee' | 'ranged';

/** Each foe the actor can attack, by id: melee when any melee weapon reaches it. */
export function reachOf(b: Battle, actor: Combatant): Map<string, Reach> {
  const out = new Map<string, Reach>();
  for (const attack of actor.attacks)
    for (const t of targets(b, actor, attack))
      if (attack.mode === 'melee') out.set(t.id, 'melee');
      else if (!out.has(t.id)) out.set(t.id, 'ranged');
  return out;
}

/** Why an attack has no one to strike, in a few words: neutral ones where no one rule is the cause. */
export function whyIdle(b: Battle, actor: Combatant, attack: Attack): string {
  if (attack.mode !== 'melee') {
    if (actor.blindRounds > 0) return 'blinded';
    // A bow in two hands, without Deadeye (SRD 2.4.4).
    return !usable(b, actor, attack) && inMelee(b, actor)
      ? 'a foe is too close'
      : 'no one to strike';
  }
  // Mist, amber and a Beast Ward keep a foe from harm within reach too.
  const open = (c: Combatant) => isUp(c) && !c.misted && !c.amber && !wardedFrom(actor, c);
  return b.combatants.some((c) => c.side !== actor.side && open(c))
    ? 'no one in reach'
    : 'no one to strike';
}
