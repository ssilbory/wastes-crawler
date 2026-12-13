// The blows of a Chrome Wastes fight, kept for the fight screen's floating numbers and flashes
// (src/render/fight-fx.ts), alongside the log.
import type { Battle, Combatant } from './types.ts';

/**
 * One attack's result: a hit and the HP it took, a miss with or without Shock, or Shock that
 * armor shrugged off. The same shape as the fantasy fight's events, so both share the numbers.
 */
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
