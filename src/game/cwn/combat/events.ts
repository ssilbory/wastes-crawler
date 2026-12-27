// A Chrome fight's blows, for the fight screen's floats and flashes (src/render/fight-fx.ts).
import type { Battle, Combatant } from './types.ts';

/** One attack's result, shaped like the fantasy fight's events so both share the floats. */
export interface BattleEvent {
  kind: 'hit' | 'shock' | 'miss' | 'turned';
  actor: string;
  target: string;
  amount: number;
  /** On ground with cover: where everyone was as it landed, by id. */
  where?: Record<string, Place>;
  /** What the foes yet to finish their turn meant to do then. */
  plans?: Battle['plans'];
}

/** Whose side someone is on, their range band, and the cover they are behind. */
export type Place = Pick<Combatant, 'side' | 'band' | 'spot'>;

/** Records a blow; a battle begun before events were kept starts its list here. */
export function recordBlow(
  b: Battle,
  kind: BattleEvent['kind'],
  actor: Combatant,
  target: Combatant,
  amount = 0,
): void {
  const e: BattleEvent = { kind, actor: actor.id, target: target.id, amount };
  if (b.ground) {
    e.where = Object.fromEntries(
      b.combatants.map(({ id, side, band, spot }) => [id, { side, band, ...(spot && { spot }) }]),
    );
    if (b.plans) e.plans = b.plans;
  }
  (b.events ??= []).push(e);
}
