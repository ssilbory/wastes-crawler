// The short list of orders in a Chrome fight on foot (Sam's call, 2026-12-26: click a foe, then
// give the order). What was clicked picks the list: attacks on a foe, moves and defense for the one
// acting, first aid for the dying. Each row says what it spends and its odds; whyNot() says whether
// it's legal (vendor/cwn-srd/ 2.4.3, 2.4.4, 2.4.6, 2.5.1, 3.4.2, 3.8.4, 4.2.6).
import { chargeable, whyNot, type Action } from '../../game/cwn/combat/actions.ts';
import { aim, engaged, isUp } from '../../game/cwn/combat/attack.ts';
import { attackOdds, type AttackOdds } from '../../game/cwn/combat/odds.ts';
import type { Battle, Combatant, CombatWeapon } from '../../game/cwn/combat/types.ts';
import { BURST_ROUNDS } from '../../rules/cwn/bands.ts';
import { nameParts } from '../chip-name.ts';
import { dyingOf } from '../cwn-commands.ts';
import { oddsText, type OddsText } from './odds-text.ts';

/** What the player clicked, for the list of orders to show. */
export type Picked = { kind: 'foe' | 'friend'; id: string } | { kind: 'self' };

export interface OrderRow {
  /** Unlike any other row's, and the same as rows come and go. */
  id: string;
  /** The key that gives it wherever it shows, and when it doesn't; null for a row past the keys. */
  key: string | null;
  name: string;
  /** What it is given with, or what it does. */
  detail: string;
  /** What it spends: "Main", "Move + Main". */
  uses: string;
  odds: OddsText | null;
  action: Action;
  /** Why it can't be given now, or null. */
  why: string | null;
}

/** The most rows the list has room for. Past 3 they are drones, which the More window has too. */
export const MOST_ROWS = 5;

/** Each order's own key, so 1 is always Shoot. */
export const FOOT_KEYS = {
  shoot: '1',
  burst: '2',
  rush: '3',
  drone: '4',
  in: '5',
  back: '6',
  cover: '7',
  defend: '8',
  withdraw: '9',
  aid: '0',
  reload: 'r',
} as const;

/** What an attack does on average, hit or miss. */
const worth = (o: AttackOdds) =>
  o.hit * ((o.damage.min + o.damage.max) / 2) + (1 - o.hit) * o.shock;

const capital = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1);

type Draft = Omit<OrderRow, 'why' | 'odds'> & { odds?: readonly (AttackOdds | null)[] };

export const rowOf = (b: Battle, { odds = [], ...row }: Draft): OrderRow => ({
  ...row,
  odds: oddsText(odds.filter((o) => o !== null)),
  why: whyNot(b, row.action),
});

/** The melee weapon to strike or rush with: the one in hand, else the one worth most here. */
function bestMelee(b: Battle, c: Combatant, t: Combatant, hand: number, charge: boolean): number {
  if (c.weapons[hand]?.melee) return hand;
  const by = c.weapons.map((w) => {
    const odds = w.melee ? attackOdds(b, c, w, t, { charge }) : null;
    return odds ? worth(odds) : w.melee ? 0 : -1;
  });
  return by.indexOf(Math.max(...by));
}

/** A drone's name without its owner's. */
const ownName = (d: Combatant) => d.name.slice(nameParts(d.name).owner.length);

/** A drone's or a held machine's guns that reach, all fired by one order. */
const gunsOf = (b: Battle, d: Combatant, t: Combatant) =>
  d.weapons.filter((w) => aim(b, d, w, t).ok);

const helperRow = (b: Battle, c: Combatant, d: Combatant, t: Combatant, i: number): OrderRow => {
  const guns = gunsOf(b, d, t);
  const held = d.hijackedBy === c.id;
  return rowOf(b, {
    id: `drone:${d.id}`,
    key: i === 0 ? FOOT_KEYS.drone : null,
    name: `Send ${ownName(d)}`,
    detail: (guns.length > 0 ? guns : d.weapons).map((w) => w.name).join(', '),
    uses: 'Main',
    odds: guns.map((w) => attackOdds(b, d, w, t)),
    action: held
      ? { kind: 'command', actor: c.id, machine: d.id, target: t.id }
      : { kind: 'drone-attack', actor: c.id, drone: d.id, target: t.id },
  });
};

/** The drones an operator flies, then the machines they hold with Hijack. */
export const helpersOf = (b: Battle, c: Combatant): Combatant[] => [
  ...b.combatants.filter((d) => d.pilot === c.id && isUp(d) && d.hijackedBy === null),
  ...b.combatants.filter((d) => d.hijackedBy === c.id && isUp(d)),
];

/** What a reload spends (3.4.2): a slow one the Main action, a quick one a Move or nothing. */
const reloadUses = (c: Combatant, w: CombatWeapon) =>
  !w.quickReload ? 'Main' : (c.skills.shoot ?? -1) >= 1 ? 'Free' : 'Move';

export function reloadRow(b: Battle, c: Combatant, weapon: number): OrderRow {
  const w = c.weapons[weapon] as CombatWeapon;
  return rowOf(b, {
    id: `reload:${weapon}`,
    key: FOOT_KEYS.reload,
    name: 'Reload',
    detail: `${w.name} ${w.loaded}/${w.magazine}`,
    uses: reloadUses(c, w),
    action: { kind: 'reload', actor: c.id, weapon },
  });
}

/** Every attack an operator could make on a foe, `hand` being the weapon in it. */
export function foeRows(b: Battle, c: Combatant, t: Combatant, hand: number): OrderRow[] {
  const out: OrderRow[] = [];
  const w = c.weapons[hand];
  const base = { actor: c.id, target: t.id };
  if (w) {
    out.push(
      rowOf(b, {
        id: 'shoot',
        key: FOOT_KEYS.shoot,
        name: w.melee ? 'Strike' : 'Shoot',
        detail: w.name,
        uses: 'Main',
        odds: [attackOdds(b, c, w, t)],
        action: { kind: 'attack', weapon: hand, ...base },
      }),
    );
    if (w.burst)
      out.push(
        rowOf(b, {
          id: 'burst',
          key: FOOT_KEYS.burst,
          name: 'Burst',
          detail: `${w.name}, ${BURST_ROUNDS} rounds`,
          uses: 'Main',
          odds: [attackOdds(b, c, w, t, { burst: true })],
          action: { kind: 'attack', weapon: hand, burst: true, ...base },
        }),
      );
  }
  const charge = c.band !== 'melee';
  const blade = bestMelee(b, c, t, hand, charge);
  const m = c.weapons[blade];
  // With a blade already in hand and both in melee, row 1 is this same strike.
  if (m?.melee && (charge ? chargeable(t) : blade !== hand))
    out.push(
      rowOf(b, {
        id: 'rush',
        key: FOOT_KEYS.rush,
        name: charge ? 'Rush' : 'Strike',
        detail: m.name,
        uses: charge ? 'Move + Main' : 'Main',
        odds: [attackOdds(b, c, m, t, { charge })],
        action: { kind: charge ? 'charge' : 'attack', weapon: blade, ...base },
      }),
    );
  if (w?.loaded === 0) out.push(reloadRow(b, c, hand));
  helpersOf(b, c).forEach((d, i) => out.push(helperRow(b, c, d, t, i)));
  return out;
}

/** The acting operator's own moves and defenses. */
export function selfRows(b: Battle, c: Combatant): OrderRow[] {
  const step = c.moveUsed ? 'Main' : 'Move';
  const caught = engaged(b, c) && !c.withdrawn;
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
        detail: caught ? 'foes in melee strike as you go' : `to ${farther} range`,
        uses: step,
      },
      { kind: 'move', actor: c.id, toward: false },
    ),
    own(
      {
        id: 'cover',
        key: FOOT_KEYS.cover,
        name: 'Take cover',
        detail: '−2 to be hit by shots',
        uses: 'Move',
      },
      { kind: 'cover', actor: c.id },
    ),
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

function friendRows(b: Battle, c: Combatant, id: string): OrderRow[] {
  const d = b.combatants.find((x) => x.id === id);
  if (d?.status === 'mortal') return [aidRow(b, c, d)];
  return d?.pilot === c.id ? droneMoves(b, c, d) : [];
}

const legal = (rows: readonly OrderRow[]) => rows.filter((r) => r.why === null);

/** Everything the click asked for, legal or not. */
function asked(b: Battle, c: Combatant, picked: Picked, t: Combatant | undefined, hand: number) {
  if (picked.kind === 'foe' && t) return foeRows(b, c, t, hand);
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
 * for R, full or not, and first aid for the friend picked, else the first of the dying.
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
  return [
    ...(t ? foeRows(b, c, t, hand) : []),
    ...selfRows(b, c),
    ...dying.filter((r) => r.key === FOOT_KEYS.aid),
    ...aidRows(b, c),
  ].find((r) => r.key === key);
}

/** Why an order can't be given, as a sentence. */
export const reasonText = (why: string): string => `${capital(why)}.`;
