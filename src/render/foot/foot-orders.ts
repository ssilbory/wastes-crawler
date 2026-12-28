// Orders in a Chrome fight on foot, as rows to press (Sam's call, 2026-12-26: click a foe, then give
// the order), and every attack on a foe. Each row says what it spends and its odds; whyNot() says
// whether it's legal (vendor/cwn-srd/ 2.4.3, 2.5.1, 3.4.2, 3.8.4, 4.2.6). The acting operator's own
// moves are in foot-moves.ts, and which rows show in foot-list.ts.
import { chargeable, whyNot, type Action } from '../../game/cwn/combat/actions.ts';
import { aim, isUp } from '../../game/cwn/combat/attack.ts';
import { attackOdds, type AttackOdds } from '../../game/cwn/combat/odds.ts';
import type { Battle, Combatant, CombatWeapon } from '../../game/cwn/combat/types.ts';
import { BURST_ROUNDS } from '../../rules/cwn/bands.ts';
import { nameParts } from '../chip-name.ts';
import { capital, oddsText, type OddsText } from './odds-text.ts';

/** What the player clicked, for the list of orders to show. */
export type Picked = { kind: 'foe' | 'friend' | 'spot'; id: string } | { kind: 'self' };

export interface OrderRow {
  /** Unlike any other row's, and the same as rows come and go. */
  id: string;
  /** The key that gives it wherever it shows, and when it doesn't; null for a row past the keys. */
  key: string | null;
  name: string;
  /** What it is given with, or what it does. */
  detail: string;
  /** Too much of it for half a line. */
  long?: true;
  /** A team move, which stands beside the others of its kind on a line of their own. */
  team?: true;
  /** The chance it works, for one with no attack in it. */
  chance?: string;
  /** What it spends: "Main", "Move + Main". */
  uses: string;
  odds: OddsText | null;
  action: Action;
  /** Why it can't be given now, or null. */
  why: string | null;
}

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
  gang: 'g',
  attack: 'a',
  mark: 'k',
  shield: 's',
  hold: 'h',
  pin: 'p',
  rake: 'f',
} as const;

/** What an attack does on average, hit or miss. */
const worth = (o: AttackOdds) =>
  o.hit * ((o.damage.min + o.damage.max) / 2) + (1 - o.hit) * o.shock;

export type Draft = Omit<OrderRow, 'why' | 'odds'> & { odds?: readonly (AttackOdds | null)[] };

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
export const ownName = (d: Combatant) => d.name.slice(nameParts(d.name).owner.length);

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

/** Why an order can't be given, as a sentence. */
export const reasonText = (why: string): string => `${capital(why)}.`;
