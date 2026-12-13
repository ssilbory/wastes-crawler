// A Chrome fight's blows, for the fight screen's floats and flashes (src/render/fight-fx.ts).
import type { Battle, Combatant } from './types.ts';

/** One attack's result, shaped like the fantasy fight's events so both share the floats. */
export interface BattleEvent {
  kind: 'hit' | 'shock' | 'miss' | 'turned';
  actor: string;
  target: string;
  amount: number;
}

/** Records a blow; a battle begun before events were kept starts its list here. */
export function recordBlow(
  b: Battle,
  kind: BattleEvent['kind'],
  actor: Combatant,
  target: Combatant,
  amount = 0,
): void {
  (b.events ??= []).push({ kind, actor: actor.id, target: target.id, amount });
}
