// Which orders show for what was clicked in a Chrome fight on foot (Sam's call, 2026-12-26): attacks
// on a foe, moves and defense for the one acting, first aid for the dying, cover for a free spot.
// Pure.
import type { Battle, Combatant } from '../../game/cwn/combat/types.ts';
import { aidRows, friendRows, selfRows, spotRow } from './foot-moves.ts';
import { FOOT_KEYS, foeRows, reloadRow, type OrderRow, type Picked } from './foot-orders.ts';

/** The most rows the list has room for. Past 3 they are drones, which the More window has too. */
export const MOST_ROWS = 5;

const legal = (rows: readonly OrderRow[]) => rows.filter((r) => r.why === null);

const pickedSpot = (b: Battle, c: Combatant, id: string): OrderRow[] =>
  (b.ground?.spots ?? []).filter((s) => s.id === id).map((s) => spotRow(b, c, s));

/** Everything the click asked for, legal or not. */
function asked(b: Battle, c: Combatant, picked: Picked, t: Combatant | undefined, hand: number) {
  if (picked.kind === 'foe' && t) return foeRows(b, c, t, hand);
  if (picked.kind === 'spot') return pickedSpot(b, c, picked.id);
  return picked.kind === 'friend' ? friendRows(b, c, picked.id) : [];
}

/**
 * The rows to show: what can be done, with nothing that can't. When nothing the click asked for can
 * be, its first row stays to say why, over the operator's own moves.
 */
export function shownRows(
  b: Battle,
  c: Combatant,
  picked: Picked,
  t: Combatant | undefined,
  hand: number,
  most = MOST_ROWS,
): OrderRow[] {
  const all = asked(b, c, picked, t, hand);
  const open = legal(all);
  if (open.length > 0) return open.slice(0, most);
  const own = selfRows(b, c);
  const moves = legal(own);
  const reason = all.slice(0, 1);
  return moves.length > 0 || reason.length > 0 ? [...reason, ...moves] : own.slice(0, 1);
}

/**
 * The order a key gives, whatever list shows: at the target for 1 to 4, a reload of the gun in hand
 * for R, full or not, first aid for the friend picked, else the first of the dying, and the spot
 * picked, else the best in reach.
 */
export function rowForKey(
  b: Battle,
  c: Combatant,
  picked: Picked,
  t: Combatant | undefined,
  hand: number,
  key: string,
): OrderRow | undefined {
  if (key === FOOT_KEYS.reload) return c.weapons[hand] && reloadRow(b, c, hand);
  const dying = picked.kind === 'friend' ? friendRows(b, c, picked.id) : [];
  const spot = picked.kind === 'spot' ? pickedSpot(b, c, picked.id) : [];
  return [
    ...spot,
    ...(t ? foeRows(b, c, t, hand) : []),
    ...selfRows(b, c),
    ...dying.filter((r) => r.key === FOOT_KEYS.aid),
    ...aidRows(b, c),
  ].find((r) => r.key === key);
}
