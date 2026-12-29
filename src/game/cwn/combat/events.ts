// A Chrome fight's blows, for the fight screen's floats and flashes (src/render/fight-fx.ts).
import type { Band } from '../../../rules/cwn/bands.ts';
import type { Battle, Combatant } from './types.ts';

/** One attack's result, shaped like the fantasy fight's events so both share the floats. */
export interface BattleEvent {
  kind: 'hit' | 'shock' | 'miss' | 'turned';
  actor: string;
  target: string;
  amount: number;
  /** A held shot, or one of a gang's with its others, or who it was meant for (team.ts). */
  held?: true;
  gang?: readonly string[];
  ward?: string;
  /** One of those a rake of covering fire caught: which rake of the fight, and where (rake.ts). */
  rake?: { no: number; band: Band };
  /** An attempt to pin the target down, and whether it did (fire-actions.ts). */
  pin?: boolean;
  /** On ground with cover: where everyone was as it landed, by id. */
  where?: Record<string, Place>;
  /** What the foes yet to finish their turn meant to do then. */
  plans?: Battle['plans'];
}

/**
 * Whose side someone is on, their range band, the cover they are behind, the team moves in force
 * from and on them, and whether they are pinned.
 */
export type Place = Pick<Combatant, 'side' | 'band' | 'spot' | 'team' | 'markedBy' | 'pinned'>;

export type BlowTags = Pick<BattleEvent, 'held' | 'gang' | 'ward' | 'rake' | 'pin'>;

/** Records a blow; a battle begun before events were kept starts its list here. */
export function recordBlow(
  b: Battle,
  kind: BattleEvent['kind'],
  actor: Combatant,
  target: Combatant,
  amount = 0,
  tags: BlowTags = {},
): void {
  const e: BattleEvent = { kind, actor: actor.id, target: target.id, amount, ...tags };
  if (b.ground) {
    e.where = Object.fromEntries(
      b.combatants.map(({ id, side, band, spot, team, markedBy, pinned }) => [
        id,
        {
          ...{ side, band, ...(spot && { spot }), ...(team && { team }) },
          ...{ ...(markedBy && { markedBy }), ...(pinned && { pinned }) },
        },
      ]),
    );
    if (b.plans) e.plans = b.plans;
  }
  (b.events ??= []).push(e);
}
