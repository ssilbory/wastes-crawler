// The crew's team moves as orders in a Chrome fight on foot (docs/rules-adaptation.md, Chrome
// Wastes: Gang up, Shield a friend, Hold a shot, and Mark): what each does, and its odds. Pure.
import { act, whyNot, type Action } from '../../game/cwn/combat/actions.ts';
import { isUp } from '../../game/cwn/combat/attack.ts';
import { attackOdds } from '../../game/cwn/combat/odds.ts';
import { spotOf, hasRoom } from '../../game/cwn/combat/spots.ts';
import { bestOf, gangOdds } from '../../game/cwn/combat/team-actions.ts';
import { combatSkill, gangOn, shieldBonus, stops } from '../../game/cwn/combat/team.ts';
import type { Battle, Combatant, CombatWeapon } from '../../game/cwn/combat/types.ts';
import { MARK_HIT, shieldChance } from '../../rules/cwn/team.ts';
import { createRng } from '../../rules/rng.ts';
import { FOOT_KEYS, rowOf, type OrderRow } from './foot-orders.ts';
import { percent } from './odds-text.ts';

export const listed = (names: readonly string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** Only to fill the shape of an order that rolls nothing. */
const NO_DICE = createRng('no dice');

/** The fight as it would be with them in the gang, to weigh its attack. */
function joined(b: Battle, a: Extract<Action, { kind: 'gang-up' }>): Battle {
  const copy = { ...b, log: [], combatants: b.combatants.map((c) => ({ ...c })) };
  act(copy, NO_DICE, a);
  return copy;
}

const nameOf = (w: CombatWeapon | undefined) => w?.name ?? 'Unarmed';

/** Joining a gang on a foe, and the attack it would then make, by whoever makes it best. */
function joinRow(b: Battle, c: Combatant, t: Combatant, hand: number): OrderRow {
  const action = { kind: 'gang-up', actor: c.id, weapon: hand, target: t.id } as const;
  const then = whyNot(b, action) === null ? joined(b, action) : null;
  const best = then && bestOf(then, t.id);
  const others = gangOn(b, t.id).filter((x) => x !== c);
  const detail =
    others.length > 0
      ? `${nameOf(c.weapons[hand])}, with ${listed(others.map((x) => x.name))}; one attacks`
      : `${nameOf(c.weapons[hand])}; one attacks, +2 per helper`;
  return rowOf(b, {
    ...{ id: 'gang-up', key: FOOT_KEYS.gang, name: others.length > 0 ? 'Join gang' : 'Gang up' },
    ...{ detail, uses: 'Main', action, team: true },
    odds: [best ? gangOdds(then, best) : null],
  });
}

/** The gang's attack: made by the one acting if they are in it, else by whoever makes it best. */
export function gangRows(b: Battle, c: Combatant, t: Combatant): OrderRow[] {
  const gang = gangOn(b, t.id);
  const mine = gang.includes(c);
  const by = mine ? c : bestOf(b, t.id);
  if (!by) return [];
  const w = by.weapons[by.team?.gang?.weapon as number];
  const others = gang.filter((x) => x !== by).map((x) => x.name);
  const with_ = others.length > 0 ? ` with ${listed(others)}` : ' alone so far';
  const row = (burst: boolean) => {
    const r = rowOf(b, {
      id: burst ? 'gang-burst' : 'gang-attack',
      key: burst ? FOOT_KEYS.burst : FOOT_KEYS.attack,
      name: burst ? 'Gang burst' : 'Gang attack',
      detail: `${by.name}, ${nameOf(w)},${with_}`,
      uses: 'Free',
      odds: [gangOdds(b, by, { burst })],
      action: { kind: 'gang-attack', actor: by.id, ...(burst && { burst }) },
      ...(mine ? {} : { team: true }),
    });
    const { odds } = r;
    // Only a single shot comes by itself.
    if (!odds || burst) return r;
    return { ...r, odds: { ...odds, notes: ['comes by itself as your turn ends', ...odds.notes] } };
  };
  return mine && w?.burst ? [row(false), row(true)] : [row(false)];
}

/** The team moves aimed at a foe. */
export function teamRows(b: Battle, c: Combatant, t: Combatant, hand: number): OrderRow[] {
  if (!b.ground) return [];
  const w = c.weapons[hand];
  const odds = w ? attackOdds(b, c, w, t) : null;
  return [
    joinRow(b, c, t, hand),
    rowOf(b, {
      ...{ id: 'mark', key: FOOT_KEYS.mark, name: 'Mark', uses: 'Move', team: true },
      detail: `the next friend to shoot it has +${MARK_HIT}`,
      action: { kind: 'mark', actor: c.id, target: t.id },
    }),
    rowOf(b, {
      ...{ id: 'hold', key: FOOT_KEYS.hold, name: 'Hold', uses: 'Move + Main', team: true },
      detail: `${nameOf(w)}, ${w?.melee && !odds ? 'as it comes within reach' : 'when it acts'}`,
      odds: [odds],
      action: { kind: 'hold', actor: c.id, weapon: hand, target: t.id },
    }),
  ];
}

/** Holding an attack for any foe who comes closer. */
const nearRow = (b: Battle, c: Combatant, hand: number): OrderRow =>
  rowOf(b, {
    ...{ id: 'hold-near', key: FOOT_KEYS.hold, name: 'Hold', uses: 'Move + Main', team: true },
    detail: `${nameOf(c.weapons[hand])}, when a foe comes ${c.weapons[hand]?.melee ? 'within reach' : 'closer'}`,
    action: { kind: 'hold', actor: c.id, weapon: hand, target: null },
  });

/** Foes who mean to attack this friend, in a way that whoever shields them could stop. */
function comers(b: Battle, c: Combatant, ward: Combatant): Combatant[] {
  return Object.entries(b.plans ?? {}).flatMap(([id, i]) => {
    const f = b.combatants.find((x) => x.id === id);
    if (!f || !isUp(f) || !('target' in i) || i.target !== ward.id) return [];
    if (i.kind === 'rush') return [f];
    const w = i.kind === 'shoot' ? f.weapons[i.weapon] : undefined;
    return w && stops(c, w) ? [f] : [];
  });
}

export function shieldRow(b: Battle, c: Combatant, t: Combatant): OrderRow {
  const most = combatSkill(c);
  const spot = spotOf(b, t);
  const shares = spot && (spot.id === c.spot || hasRoom(b, spot));
  const chances = comers(b, c, t).map(
    (f) => `${percent(shieldChance(f.skillBonus ?? 0, [shieldBonus(c)]))}% to stop ${f.name}`,
  );
  return rowOf(b, {
    ...{ id: `shield:${t.id}`, key: FOOT_KEYS.shield, name: 'Shield', uses: 'Move' },
    detail: [
      `takes ${c.shielding?.gunfire ? 'blows and shots' : 'blows'} for ${t.name}, ${most} at most`,
      ...chances.slice(0, 2),
      ...(c.spot && !shares ? ['leaves cover'] : []),
    ].join('; '),
    long: true,
    action: { kind: 'shield', actor: c.id, target: t.id },
  });
}

/** Everyone they could shield, whoever a foe means to strike first, then the worst hurt. */
export function shieldRows(b: Battle, c: Combatant): OrderRow[] {
  if (!b.ground) return [];
  const friends = b.combatants.filter((x) => x.side === c.side && x !== c && isUp(x));
  const need = (x: Combatant) => (comers(b, c, x).length > 0 ? 1 : 0) - x.hp / (x.maxHp * 2);
  return friends.sort((x, y) => need(y) - need(x)).map((x) => shieldRow(b, c, x));
}

/** The team moves that need no foe: shielding whoever needs it most, and holding for anyone. */
export function ownTeamRows(b: Battle, c: Combatant, hand: number): OrderRow[] {
  if (!b.ground) return [];
  const shield = shieldRows(b, c).find((r) => r.why === null);
  return [...(shield ? [{ ...shield, team: true as const }] : []), nearRow(b, c, hand)];
}

/** What the More window's Team tab has: every team move they could make now, with no keys. */
export const teamShown = (
  b: Battle,
  c: Combatant,
  t: Combatant | undefined,
  hand: number,
): OrderRow[] =>
  (b.ground
    ? [
        ...(t ? [...gangRows(b, c, t), ...teamRows(b, c, t, hand)] : []),
        nearRow(b, c, hand),
        ...shieldRows(b, c),
      ]
    : []
  )
    .filter((r) => r.why === null)
    .map((r) => {
      const row = { ...r, key: null, name: full(r) };
      delete row.team;
      return row;
    });

/** A name that says it all, away from what was picked. */
function full(r: OrderRow): string {
  if (r.id === 'hold') return 'Hold for it';
  return r.id === 'hold-near' ? 'Hold for anyone' : r.name;
}
