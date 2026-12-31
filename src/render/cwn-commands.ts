// The orders open to one operator in a Chrome Wastes fight, as a numbered menu (Sam's ask,
// 2026-11-29, after the fantasy fight's command menu): attacks with each weapon at the target,
// driving stunts (Driving for range), mounted guns, moves, defense, first aid, and drones. Each
// says why it can't be taken now, if it can't (vendor/cwn-srd/ 2.4.3, 2.4.4, 2.4.8, 3.4.5, 3.8.4).
import { chargeable, whyNot, type Action } from '../game/cwn/combat/actions.ts';
import { aim, isUp } from '../game/cwn/combat/attack.ts';
import { canRunOver } from '../game/cwn/combat/road-actions.ts';
import { ROAD_BANDS } from '../game/cwn/combat/driving.ts';
import { hasWorkingVehicle } from '../game/cwn/combat/harm.ts';
import { betterSpot } from '../game/cwn/combat/spots.ts';
import type { Battle, Combatant, CombatWeapon } from '../game/cwn/combat/types.ts';
import { diceText } from './bestiary-view.ts';

/** The keys for the first ten commands: 1 to 9, then 0. */
export const ORDER_KEYS: readonly string[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

export type CommandGroup = 'Attack' | 'Drive' | 'Gun' | 'Move' | 'Defend' | 'Aid' | 'Drone';

/** What an order is given with: a weapon, the wheel, a mounted gun, or a drone. */
export interface Weapon {
  key: string;
  name: string;
  /** What its mods have going: "Lit, armed". */
  state?: string;
}

export interface Command {
  group: CommandGroup;
  label: string;
  action: Action;
  /** Why it can't be taken now, or null. */
  why: string | null;
  /** The weapon to pick before this order shows; null for one that needs none. */
  weapon: Weapon | null;
}

/** The d20 roll to hit the target, as "d20 +3", or null if it can't be aimed. */
export function oddsOf(b: Battle, c: Combatant, w: CombatWeapon, t: Combatant): string | null {
  const sighted = aim(b, c, w, t);
  if (!sighted.ok) return null;
  const n = (w.mounted ? c.gunnery : w.hit) + sighted.modifier;
  return `d20 ${n >= 0 ? '+' : ''}${n}`;
}

/** A weapon's mods at work: its heat cells lit, its Shock Burst armed. */
export function stateOf(w: CombatWeapon): string {
  const on = [w.heat?.lit && 'lit', w.shockBurst?.state === 'armed' && 'armed'];
  const text = on.filter(Boolean).join(', ');
  return text.slice(0, 1).toUpperCase() + text.slice(1);
}

/** What a weapon's Shock Burst does to its next attack: "next hit +2d6, miss +2 Shock". */
function burstText({ damage, shock }: NonNullable<CombatWeapon['shockBurst']>, w: CombatWeapon) {
  return `next hit +${diceText(damage)}${w.melee && w.shock ? `, miss +${shock} Shock` : ''}`;
}

/** Who can be aimed at: foes still up and not riding inside something (shoot the vehicle). */
export const targets = (b: Battle) =>
  b.combatants.filter((x) => x.side === 'enemy' && isUp(x) && !x.aboard);

/** "Veteran Gang Bruiser 2 (close, anti-materiel rifle)": where a target is, and a heavy weapon. */
export function targetLabel(c: Combatant): string {
  const heavy = c.kind === 'npc' ? c.weapons.find((w) => w.heavy) : undefined;
  return `${c.name} (${c.band}${heavy ? `, ${heavy.name.toLowerCase()}` : ''})`;
}

/** The dying on an operator's side, for first aid. */
export const dyingOf = (b: Battle, c: Combatant) =>
  b.combatants.filter((x) => x.side === c.side && x.status === 'mortal');

export function commandsFor(b: Battle, c: Combatant, t: Combatant | undefined): Command[] {
  const out: Command[] = [];
  let held: Weapon | null = null;
  const add = (group: CommandGroup, label: string, action: Action) =>
    out.push({ group, label, action, why: whyNot(b, action), weapon: held });
  const at = (w: CombatWeapon, target: Combatant) => {
    const odds = oddsOf(b, c, w, target);
    return odds ? ` (${odds})` : '';
  };
  const vehicle = b.combatants.find((v) => v.id === c.aboard && isUp(v));
  if (vehicle && c.driving) {
    held = { key: 'wheel', name: 'The wheel' };
    if (t) {
      const opposed = hasWorkingVehicle(b, t.side);
      if (opposed) {
        add('Drive', `Close in on ${t.name}`, {
          kind: 'drive',
          actor: c.id,
          target: t.id,
          toward: true,
        });
      } else {
        for (const band of ROAD_BANDS) {
          add('Drive', `Drive to ${band} range`, {
            kind: 'set-range',
            actor: c.id,
            target: t.id,
            band,
          });
        }
      }
      if (opposed || vehicle.band === 'extreme') {
        add(
          'Drive',
          `${vehicle.band === 'extreme' ? 'Get away from' : 'Pull back from'} ${t.name}`,
          {
            kind: 'drive',
            actor: c.id,
            target: t.id,
            toward: false,
          },
        );
      }
      if (t.kind === 'vehicle')
        add('Drive', `Ram ${t.name}`, { kind: 'ram', actor: c.id, target: t.id });
      else if (canRunOver(b, t))
        add('Drive', `Run over ${t.name}`, { kind: 'ram', actor: c.id, target: t.id });
    }
  } else if (vehicle) {
    vehicle.weapons.forEach((g, mount) => {
      held = { key: `mount:${mount}`, name: `Mounted ${g.name}` };
      if (t)
        add('Gun', `Fire mounted ${g.name}${at(g, t)}`, {
          kind: 'fire-mount',
          actor: c.id,
          mount,
          target: t.id,
        });
      add('Gun', `Reload mounted ${g.name}`, { kind: 'reload-mount', actor: c.id, mount });
    });
  }
  if (!c.driving) {
    c.weapons.forEach((w, weapon) => {
      held = { key: `own:${w.id}`, name: w.name, state: stateOf(w) };
      if (t && !(vehicle && w.melee)) {
        add('Attack', `${w.name}${at(w, t)}`, {
          kind: 'attack',
          actor: c.id,
          weapon,
          target: t.id,
        });
        if (w.burst)
          add('Attack', `Burst: ${w.name}`, {
            kind: 'attack',
            actor: c.id,
            weapon,
            target: t.id,
            burst: true,
          });
        if (w.melee && !vehicle && chargeable(t))
          add('Attack', `Charge: ${w.name}`, { kind: 'charge', actor: c.id, weapon, target: t.id });
      }
      if (w.shockBurst)
        add('Attack', `Shock Burst: ${burstText(w.shockBurst, w)}`, {
          kind: 'shock-burst',
          actor: c.id,
          weapon,
        });
      if (w.heat)
        add(
          'Attack',
          `Thermal Charge: ${w.heat.damage ? `+${w.heat.damage} damage, ` : ''}+${w.heat.shock} Shock this fight`,
          {
            kind: 'thermal-charge',
            actor: c.id,
            weapon,
          },
        );
      if (w.magazine !== null)
        add('Gun', `Reload ${w.name}`, { kind: 'reload', actor: c.id, weapon });
    });
  }
  held = null;
  if (vehicle) add('Move', `Bail out of ${vehicle.name}`, { kind: 'bail-out', actor: c.id });
  else {
    add('Move', 'Move in', { kind: 'move', actor: c.id, toward: true });
    add('Move', 'Move back', { kind: 'move', actor: c.id, toward: false });
    add('Move', 'Fighting withdrawal', { kind: 'withdraw', actor: c.id });
    const best = betterSpot(b, c);
    if (best)
      add('Defend', `Take cover: ${best.name}`, { kind: 'take-spot', actor: c.id, spot: best.id });
    else add('Defend', 'Take cover', { kind: 'cover', actor: c.id });
    add('Defend', 'Total defense', { kind: 'total-defense', actor: c.id });
  }
  for (const d of dyingOf(b, c))
    add('Aid', `Stabilize ${d.name}`, { kind: 'first-aid', actor: c.id, target: d.id });
  for (const d of b.combatants.filter((x) => x.pilot === c.id && isUp(x))) {
    held = { key: `drone:${d.id}`, name: d.name };
    if (t)
      add('Drone', `${d.name}: attack`, {
        kind: 'drone-attack',
        actor: c.id,
        drone: d.id,
        target: t.id,
      });
    add('Drone', `${d.name}: move in`, {
      kind: 'drone-move',
      actor: c.id,
      drone: d.id,
      toward: true,
    });
    add('Drone', `${d.name}: move back`, {
      kind: 'drone-move',
      actor: c.id,
      drone: d.id,
      toward: false,
    });
  }
  return out;
}

/** The weapons these orders are given with, in order: two of a name are numbered, then any state. */
export function weaponsOf(commands: readonly Command[]): Weapon[] {
  const all = new Map<string, Weapon>();
  for (const { weapon } of commands) if (weapon) all.set(weapon.key, weapon);
  const list = [...all.values()];
  return list.map((w, i) => {
    const same = list.filter((x) => x.name === w.name);
    const nth = list.slice(0, i).filter((x) => x.name === w.name).length + 1;
    const name = same.length > 1 ? `${w.name} ${nth}` : w.name;
    return { key: w.key, name: w.state ? `${w.state}: ${name}` : name };
  });
}

/** The weapon in hand: the one picked, while there is one; else the first. */
export const inHand = (weapons: readonly Weapon[], picked: string | null | undefined) =>
  (weapons.find((w) => w.key === picked) ?? weapons[0])?.key ?? null;

/**
 * The numbered orders with one weapon picked: that weapon's, then every order that needs none,
 * with first aid for one of the dying at a time. Never more than the number keys can give.
 */
export function ordersFor(
  commands: readonly Command[],
  weapon: string | null,
  patient: string | null = null,
): Command[] {
  const aid = commands.filter((x) => x.action.kind === 'first-aid');
  const helped = aid.find((x) => (x.action as { target: string }).target === patient) ?? aid[0];
  return [
    ...commands.filter((x) => x.weapon?.key === weapon),
    ...commands.filter((x) => !x.weapon && (x === helped || !aid.includes(x))),
  ];
}
