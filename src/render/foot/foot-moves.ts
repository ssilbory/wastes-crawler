// The acting operator's own orders in a Chrome fight on foot: moves, cover, defenses, first aid, and
// their drones' moves (vendor/cwn-srd/ 2.4.3, 2.4.4, 2.4.5.2, 2.4.6, 3.8.4; docs/rules-adaptation.md,
// Chrome Wastes: Cover spots). Pure.
import type { Action } from '../../game/cwn/combat/actions.ts';
import { drawsBlows } from '../../game/cwn/combat/moves.ts';
import { betterSpot, spotsInReach, type Spot } from '../../game/cwn/combat/spots.ts';
import type { Battle, Combatant } from '../../game/cwn/combat/types.ts';
import { dyingOf } from '../cwn-commands.ts';
import { signed } from './foot-cover.ts';
import { FOOT_KEYS, ownName, rowOf, type Draft, type OrderRow } from './foot-orders.ts';

/** What a move spends: the Main action once the Move is gone (2.4.3). */
const stepUses = (c: Combatant) => (c.moveUsed ? 'Main' : 'Move');
const STRUCK = 'foes in melee strike as you go';

/** Moving to a spot: what is there, what it takes off a shot, and who strikes on the way. */
export function spotRow(b: Battle, c: Combatant, s: Spot): OrderRow {
  const struck = drawsBlows(b, c);
  const at = s.band === c.band ? '' : `, ${s.band} range`;
  return rowOf(b, {
    id: `cover:${s.id}`,
    key: FOOT_KEYS.cover,
    name: 'Take cover',
    detail: `${s.name}, ${s.cover} ${signed(s)}${at}${struck ? `; ${STRUCK}` : ''}`,
    ...(struck ? { long: true } : {}),
    uses: stepUses(c),
    action: { kind: 'take-spot', actor: c.id, spot: s.id },
  });
}

/** Every spot they could move to now, best first. */
export const spotRows = (b: Battle, c: Combatant): OrderRow[] =>
  spotsInReach(b, c).map((s) => spotRow(b, c, s));

/** Cover, on the one key: the best spot in reach, or cover anywhere where none is drawn. */
function coverRow(b: Battle, c: Combatant): OrderRow {
  const best = betterSpot(b, c);
  if (best) return spotRow(b, c, best);
  const row = rowOf(b, {
    id: 'cover',
    key: FOOT_KEYS.cover,
    name: 'Take cover',
    detail: '−2 to be hit by shots',
    uses: 'Move',
    action: { kind: 'cover', actor: c.id },
  });
  if (!b.ground) return row;
  return { ...row, why: c.spot ? 'no better cover in reach' : 'no free cover in reach' };
}

/** The acting operator's own moves and defenses. */
export function selfRows(b: Battle, c: Combatant): OrderRow[] {
  const step = stepUses(c);
  const caught = drawsBlows(b, c);
  const to = { melee: ['melee', 'close'], close: ['melee', 'far'], far: ['close', 'far'] } as const;
  const [nearer, farther] = to[c.band as keyof typeof to];
  const own = (draft: Omit<Draft, 'action'>, action: Action) => rowOf(b, { ...draft, action });
  return [
    own(
      { id: 'in', key: FOOT_KEYS.in, name: 'Move in', detail: `to ${nearer} range`, uses: step },
      { kind: 'move', actor: c.id, toward: true },
    ),
    own(
      {
        id: 'back',
        key: FOOT_KEYS.back,
        name: 'Move back',
        detail: caught ? STRUCK : `to ${farther} range`,
        uses: step,
      },
      { kind: 'move', actor: c.id, toward: false },
    ),
    coverRow(b, c),
    own(
      {
        id: 'defend',
        key: FOOT_KEYS.defend,
        name: 'Total defense',
        detail: '+2 AC and no Shock',
        uses: 'Main',
      },
      { kind: 'total-defense', actor: c.id },
    ),
    own(
      {
        id: 'withdraw',
        key: FOOT_KEYS.withdraw,
        name: 'Withdraw',
        detail: 'then move back unstruck',
        uses: 'Main',
      },
      { kind: 'withdraw', actor: c.id },
    ),
  ];
}

const aidRow = (b: Battle, c: Combatant, d: Combatant): OrderRow =>
  rowOf(b, {
    id: `aid:${d.id}`,
    key: FOOT_KEYS.aid,
    name: 'First aid',
    detail: `stabilize ${d.name}`,
    uses: 'Main',
    action: { kind: 'first-aid', actor: c.id, target: d.id },
  });

/** First aid for each of the dying. */
export const aidRows = (b: Battle, c: Combatant): OrderRow[] =>
  dyingOf(b, c).map((d) => aidRow(b, c, d));

/** A drone's own moves, which take its pilot's Move action (3.8.4). */
export const droneMoves = (b: Battle, c: Combatant, d: Combatant): OrderRow[] =>
  [true, false].map((toward) =>
    rowOf(b, {
      id: `drone-${toward ? 'in' : 'back'}:${d.id}`,
      key: null,
      name: `${ownName(d)}: move ${toward ? 'in' : 'back'}`,
      detail: `now at ${d.band} range`,
      uses: 'Move',
      action: { kind: 'drone-move', actor: c.id, drone: d.id, toward },
    }),
  );

export function friendRows(b: Battle, c: Combatant, id: string): OrderRow[] {
  const d = b.combatants.find((x) => x.id === id);
  if (d?.status === 'mortal') return [aidRow(b, c, d)];
  return d?.pilot === c.id ? droneMoves(b, c, d) : [];
}
