// Which orders show for what was clicked in a Chrome fight on foot (Sam's call, 2026-12-26): attacks
// on a foe, moves and defense for the one acting, first aid for the dying, cover for a free spot;
// and the team moves that go with it. Pure.
import type { Battle, Combatant } from '../../game/cwn/combat/types.ts';
import { rakeRows } from './foot-fire.ts';
import { aidRows, friendRows, selfRows, spotRow } from './foot-moves.ts';
import { FOOT_KEYS, foeRows, reloadRow, type OrderRow, type Picked } from './foot-orders.ts';
import { gangRows, ownTeamRows, shieldRow, teamRows } from './foot-team.ts';

/** The most rows the list has room for. Past 3 they are drones, which the More window has too. */
export const MOST_ROWS = 5;

const legal = (rows: readonly OrderRow[]) => rows.filter((r) => r.why === null);

const pickedSpot = (b: Battle, c: Combatant, id: string): OrderRow[] =>
  (b.ground?.spots ?? []).filter((s) => s.id === id).map((s) => spotRow(b, c, s));

/** Every attack on a foe, with covering fire over the band it is in after a plain shot at it. */
function attacks(b: Battle, c: Combatant, t: Combatant, hand: number): OrderRow[] {
  const all = foeRows(b, c, t, hand);
  return [...all.slice(0, 1), ...rakeRows(b, c, t.band, hand), ...all.slice(1)];
}

/** Everything the click asked for, legal or not. */
function asked(b: Battle, c: Combatant, picked: Picked, t: Combatant | undefined, hand: number) {
  if (picked.kind === 'foe' && t)
    return [
      ...attacks(b, c, t, hand),
      ...(b.ground ? gangRows(b, c, t) : []),
      ...teamRows(b, c, t, hand),
    ];
  if (picked.kind === 'spot') return pickedSpot(b, c, picked.id);
  if (picked.kind === 'friend') return friendOrders(b, c, picked.id);
  return ownTeamRows(b, c, hand);
}

/** What can be done for a friend, or with a drone. */
function friendOrders(b: Battle, c: Combatant, id: string): OrderRow[] {
  const friend = b.ground && b.combatants.find((x) => x.id === id);
  const shield = friend ? [shieldRow(b, c, friend)].filter((r) => r.why === null) : [];
  return [...friendRows(b, c, id), ...shield];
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
  const everything = asked(b, c, picked, t, hand);
  const all = everything.filter((r) => !r.team);
  const open = legal(all);
  const team = legal(everything.filter((r) => r.team));
  if (open.length > 0) return [...open.slice(0, most), ...team];
  const own = selfRows(b, c);
  const moves = legal(own);
  const reason = all.slice(0, 1);
  const rest = moves.length > 0 || reason.length > 0 ? [...reason, ...moves] : own.slice(0, 1);
  return [...rest, ...team];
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
  const friend = picked.kind === 'friend' ? friendOrders(b, c, picked.id) : [];
  const spot = picked.kind === 'spot' ? pickedSpot(b, c, picked.id) : [];
  return [
    ...spot,
    // A gang's burst comes before their own, whose Main action has gone to it.
    ...(t && b.ground ? gangRows(b, c, t) : []),
    ...(t ? attacks(b, c, t, hand) : []),
    ...(t && picked.kind !== 'self' ? teamRows(b, c, t, hand) : []),
    ...selfRows(b, c),
    ...friend.filter((r) => r.key === FOOT_KEYS.aid || r.key === FOOT_KEYS.shield),
    ...ownTeamRows(b, c, hand),
    ...(t ? teamRows(b, c, t, hand) : []),
    ...aidRows(b, c),
  ].find((r) => r.key === key);
}
