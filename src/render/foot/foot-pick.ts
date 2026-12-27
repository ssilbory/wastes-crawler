// Whom a press on the scene picks in a Chrome fight on foot, and so which orders show. Pure.
import { whyNot } from '../../game/cwn/combat/actions.ts';
import type { Battle, Combatant } from '../../game/cwn/combat/types.ts';
import { targets } from '../cwn-commands.ts';
import type { Picked } from './foot-orders.ts';

const REACH = ['melee', 'close', 'far', 'extreme'];

/** Foes who can be aimed at, the nearest first. */
export const foesInReach = (b: Battle): Combatant[] =>
  [...targets(b)].sort((x, y) => REACH.indexOf(x.band) - REACH.indexOf(y.band));

/** The foe after this one, round to the first. */
export function nextFoe(b: Battle, id: string | undefined): string | undefined {
  const foes = foesInReach(b);
  return foes[(foes.findIndex((f) => f.id === id) + 1) % foes.length]?.id;
}

/** Whom T aims at: the next foe, or the one aimed at already while another list hides them. */
export const nextAim = (
  b: Battle,
  picked: Picked,
  aimed: Combatant | undefined,
): string | undefined => (picked.kind === 'foe' ? nextFoe(b, aimed?.id) : aimed?.id);

/** Whether the one acting could shield this friend now. */
const canShield = (b: Battle, actor: Combatant, target: string): boolean =>
  whyNot(b, { kind: 'shield', actor: actor.id, target }) === null;

/** What pressing someone does: aims at them, shows orders for them, or has them act. */
export function pressOn(b: Battle, actor: Combatant, id: string): Picked | { kind: 'act' } | null {
  const c = b.combatants.find((x) => x.id === id);
  if (!c) return null;
  if (c.id === actor.id) return { kind: 'self' };
  if (c.side !== actor.side) return targets(b).includes(c) ? { kind: 'foe', id } : null;
  if (c.status === 'mortal') return { kind: 'friend', id };
  if (c.status !== 'up') return null;
  if (c.pilot === actor.id || canShield(b, actor, id)) return { kind: 'friend', id };
  return c.kind === 'operator' ? { kind: 'act' } : null;
}

/** Whether the one acting could move to a spot now. */
export const canTake = (b: Battle, actor: Combatant, spot: string): boolean =>
  whyNot(b, { kind: 'take-spot', actor: actor.id, spot }) === null;

/** What is picked, while it still can be: else the foe aimed at, else the operator's own orders. */
export function stillPicked(
  b: Battle,
  actor: Combatant,
  picked: Picked | null,
  aimed: Combatant | undefined,
): Picked {
  if (picked?.kind === 'self') return picked;
  if (picked?.kind === 'spot' && canTake(b, actor, picked.id)) return picked;
  if (picked?.kind === 'friend') {
    const now = pressOn(b, actor, picked.id);
    if (now?.kind === 'friend') return now;
  }
  return aimed ? { kind: 'foe', id: aimed.id } : { kind: 'self' };
}
