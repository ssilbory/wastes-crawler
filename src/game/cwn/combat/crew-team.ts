// The team moves the crew make on auto-resolve in a fight on foot (docs/rules-adaptation.md, Chrome
// Wastes: Gang up, Shield a friend, Hold a shot, and Mark), by simple rules and without a die rolled.
import { shieldChance } from '../../../rules/cwn/team.ts';
import type { Action } from './actions.ts';
import { aim, isUp } from './attack.ts';
import { attackOdds } from './odds.ts';
import { hasRoom, spotOf } from './spots.ts';
import { bestAttack } from './targeting.ts';
import { teamWhyNot } from './team-actions.ts';
import { gangOn, shieldBonus, stops } from './team.ts';
import type { Battle, Combatant, CombatWeapon } from './types.ts';

type Shot = Extract<Action, { kind: 'attack' }>;

/** Someone who could attack a foe this turn, and the weapon for it. */
interface Hitter {
  c: Combatant;
  weapon: number;
}

const find = (b: Battle, id: string) => b.combatants.find((c) => c.id === id) as Combatant;

/** The crew who still have their Main action, in the order they act. */
const waiting = (b: Battle, but: Combatant): Combatant[] =>
  b.combatants.filter(
    (c) => c !== but && c.side === but.side && c.kind === 'operator' && isUp(c) && !c.mainUsed,
  );

/** What an attack takes off a foe on average, with so many others in a gang helping. */
export function worthOf(b: Battle, { c, weapon }: Hitter, t: Combatant, help = 0): number {
  const w = c.weapons[weapon] as CombatWeapon;
  const gang = Array<string>(help).fill(c.id);
  const by = [false, ...(w.burst && (w.loaded as number) >= 3 ? [true] : [])].map((burst) => {
    const o = attackOdds(b, c, w, t, { burst, gang });
    if (!o) return 0;
    const mean = Math.min(t.hp, (o.damage.min + o.damage.max) / 2);
    return o.hit * mean + (1 - o.hit) * Math.min(t.hp, o.shock);
  });
  return Math.max(...by);
}

/** The most a gang of these would do with one attack. */
const together = (b: Battle, all: readonly Hitter[], t: Combatant) =>
  Math.max(0, ...all.map((h) => worthOf(b, h, t, all.length - 1)));

/** How much better a gang must look than everyone attacking alone. */
const WORTH_IT = 1.15;

/** Whether to join or start a gang rather than take this shot: only where single attacks are poor. */
export function gangUp(b: Battle, c: Combatant, shot: Shot): Action {
  const t = find(b, shot.target);
  const me = { c, weapon: shot.weapon };
  const join: Action = { kind: 'gang-up', actor: c.id, weapon: shot.weapon, target: t.id };
  const alone = worthOf(b, me, t);
  const inIt = gangOn(b, t.id).map((x) => ({ c: x, weapon: x.team?.gang?.weapon as number }));
  if (inIt.length >= 4) return shot;
  if (inIt.length > 0)
    return together(b, [...inIt, me], t) - together(b, inIt, t) > alone * WORTH_IT ? join : shot;
  const others = waiting(b, c).flatMap((x): Hitter[] => {
    const a = bestAttack(
      { ...b, combatants: [...b.combatants.filter((f) => f.side === x.side), t] },
      x,
    );
    // Another foe in melee can still keep their gun from firing.
    const reaches = a && aim(b, x, x.weapons[a.weapon] as CombatWeapon, t).ok;
    return reaches ? [{ c: x, weapon: a.weapon }] : [];
  });
  const all = [me, ...others]
    .map((h) => ({ ...h, alone: worthOf(b, h, t) }))
    .sort((x, y) => y.alone - x.alone);
  // The best attacker, with the help of those who would do least by themselves.
  const gangs = [1, 2, 3].flatMap((n) => {
    const set = all.length > n ? [...all.slice(0, 1), ...all.slice(-n)] : [];
    return set.some((h) => h.c === c)
      ? [together(b, set, t) - WORTH_IT * set.reduce((s, h) => s + h.alone, 0)]
      : [];
  });
  return Math.max(0, ...gangs) > 0 ? join : shot;
}

/** A badly hurt friend a foe means to strike, whom they are fit to shield, if any. */
export function shieldFor(b: Battle, c: Combatant): Action | null {
  if (c.hp * 2 < c.maxHp) return null;
  for (const [id, i] of Object.entries(b.plans ?? {})) {
    const foe = find(b, id);
    if (!isUp(foe) || (i.kind !== 'rush' && i.kind !== 'shoot')) continue;
    const ward = find(b, i.target);
    const w = i.kind === 'shoot' ? (foe.weapons[i.weapon] as CombatWeapon) : null;
    if (ward === c || !isUp(ward) || ward.hp * 3 > ward.maxHp || ward.hp >= c.hp) continue;
    if (w && !stops(c, w)) continue;
    const spot = spotOf(b, ward);
    if (c.spot && c.spot !== ward.spot && !(spot && hasRoom(b, spot))) continue;
    if (shieldChance(foe.skillBonus ?? 0, [shieldBonus(c)]) < 0.5) continue;
    const shield = { kind: 'shield', actor: c.id, target: ward.id } as const;
    if (teamWhyNot(b, c, shield) === null) return shield;
  }
  return null;
}

/** A foe one of the crew will shoot at later this turn, for whoever has a Move to spare. */
export function markFor(b: Battle, c: Combatant): Action | null {
  for (const friend of waiting(b, c)) {
    const shot = bestAttack(b, friend);
    if (!shot || friend.weapons[shot.weapon]?.melee) continue;
    if (find(b, shot.target).markedBy === undefined)
      return { kind: 'mark', actor: c.id, target: shot.target };
  }
  return null;
}

/** With nothing in reach, a loaded gun held for foes who mean to come closer. */
export function holdFor(b: Battle, c: Combatant): Action | null {
  const comes = Object.entries(b.plans ?? {}).some(
    ([id, i]) => isUp(find(b, id)) && (i.kind === 'rush' || i.kind === 'move'),
  );
  const guns = c.weapons.map((w) => (w.melee || w.loaded === 0 ? -1 : w.hit + w.damageBonus));
  const weapon = guns.indexOf(Math.max(...guns));
  return comes && (guns[weapon] ?? -1) >= 0
    ? { kind: 'hold', actor: c.id, weapon, target: null }
    : null;
}
