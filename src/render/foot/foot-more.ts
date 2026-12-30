// What the More window has in a Chrome fight on foot: everything the short list of orders
// (foot-orders.ts) leaves out, each kind on a tab of its own. Pure.
import { castWhyNot } from '../../game/cwn/combat/casting.ts';
import type { Battle, Combatant, CombatWeapon } from '../../game/cwn/combat/types.ts';
import { diceText } from '../bestiary-view.ts';
import { commandsFor, targets, type Command } from '../cwn-commands.ts';
import { canHack } from '../cwn-hacking.ts';
import { aidRows, droneMoves, spotRows } from './foot-moves.ts';
import { foeRows, helpersOf, reloadRow, rowOf, type OrderRow } from './foot-orders.ts';
import { teamShown } from './foot-team.ts';

export type MoreTab = 'kit' | 'team' | 'cover' | 'drones' | 'hack' | 'spells' | 'summons' | 'arts';

/** The tabs an operator has: their kit always, then whatever else they can do. */
export function moreTabs(b: Battle, c: Combatant): { key: MoreTab; label: string }[] {
  const hasted = castWhyNot(b, c, { kind: 'hasten', actor: c.id }) === null;
  const all: [boolean, MoreTab, string][] = [
    [true, 'kit', 'Kit'],
    [teamShown(b, c, targets(b)[0], 0).length > 0, 'team', 'Team'],
    [coverShown(b, c).length > 0, 'cover', 'Cover'],
    [helpersOf(b, c).length > 0, 'drones', 'Drones'],
    [canHack(b, c), 'hack', 'Hack'],
    [Boolean(c.mage) || hasted || c.wands.length > 0, 'spells', c.mage ? 'Spells' : 'Magic'],
    [Boolean(c.summon), 'summons', 'Summons'],
    [Boolean(c.graced || c.reflexes), 'arts', 'Arts'],
  ];
  return all.filter(([has]) => has).map(([, key, label]) => ({ key, label }));
}

const burstDetail = (w: CombatWeapon, burst: NonNullable<CombatWeapon['shockBurst']>) =>
  `${w.name}: next hit +${diceText(burst.damage)}` +
  (w.melee && w.shock ? `, or +${burst.shock} Shock on a miss` : '');

/** Reloads, weapon mods (vendor/cwn-srd/ 3.4.5), and first aid. */
export function kitRows(b: Battle, c: Combatant): OrderRow[] {
  const guns = c.weapons.flatMap((w, i) =>
    w.magazine === null ? [] : [{ ...reloadRow(b, c, i), key: null }],
  );
  const mods = c.weapons.flatMap((w, weapon) => [
    ...(w.shockBurst
      ? [
          rowOf(b, {
            id: `burst:${weapon}`,
            key: null,
            name: 'Arm Shock Burst',
            detail: burstDetail(w, w.shockBurst),
            uses: 'Free',
            action: { kind: 'shock-burst', actor: c.id, weapon },
          }),
        ]
      : []),
    ...(w.heat
      ? [
          rowOf(b, {
            id: `heat:${weapon}`,
            key: null,
            name: 'Thermal Charge',
            detail: `${w.name}: ${w.heat.damage ? `+${w.heat.damage} damage, ` : ''}+${w.heat.shock} Shock this fight`,
            uses: 'Free',
            action: { kind: 'thermal-charge', actor: c.id, weapon },
          }),
        ]
      : []),
  ]);
  return [...guns, ...mods, ...aidRows(b, c).map((r) => ({ ...r, key: null }))];
}

/** What the Kit tab shows: all that can be done, and a spent weapon mod to say why it can't be. */
export const kitShown = (b: Battle, c: Combatant): OrderRow[] =>
  kitRows(b, c).filter((r) => r.why === null || /^(burst|heat):/.test(r.id));

/** Every spot they can move to now, whether or not the scene has room to draw it. */
export const coverShown = (b: Battle, c: Combatant): OrderRow[] =>
  spotRows(b, c)
    .filter((r) => r.why === null)
    .map((r) => ({ ...r, key: null }));

/** What a default order is chosen from, in turn: the weapon in hand, orders with none, the rest. */
export function defaultOrders(
  b: Battle,
  c: Combatant,
  t: Combatant | undefined,
  hand: number,
): Command[] {
  const all = commandsFor(b, c, t);
  // By its place among their weapons, as two can share an id.
  const held = all.filter(({ action }) => 'weapon' in action && action.weapon === hand);
  return [...held, ...all.filter((x) => x.weapon === null), ...all];
}

/** Each drone's or held machine's attack on the target, and the drones' own moves. */
export function droneRows(b: Battle, c: Combatant, t: Combatant | undefined): OrderRow[] {
  const attacks = t ? foeRows(b, c, t, 0).filter((r) => r.id.startsWith('drone:')) : [];
  return helpersOf(b, c).flatMap((d) => [
    ...attacks.filter((r) => r.id === `drone:${d.id}`).map((r) => ({ ...r, key: null })),
    ...(d.pilot === c.id && d.hijackedBy === null ? droneMoves(b, c, d) : []),
  ]);
}
