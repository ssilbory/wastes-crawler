// What an attack is worth on foot, for whoever the game plays to choose by: its odds as numbers,
// without a die rolled.
import { foesOf, isUp } from './attack.ts';
import { attackOdds } from './odds.ts';
import type { Battle, Combatant, CombatWeapon } from './types.ts';

/** Someone who could attack a foe this turn, and the weapon for it. */
export interface Hitter {
  c: Combatant;
  weapon: number;
}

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

const best = (b: Battle, c: Combatant, t: Combatant, melee = false): number =>
  Math.max(
    0,
    ...c.weapons.map((w, weapon) => (melee && !w.melee ? 0 : worthOf(b, { c, weapon }, t))),
  );

/** The most someone would take off any one foe with their next Main action, moving in if they can. */
export function threat(b: Battle, c: Combatant): number {
  const foes = foesOf(b, c).filter((t) => isUp(t) && t.kind !== 'passenger');
  const closes = c.band === 'close' && !c.pinned && !c.fixed && !c.spell.snared;
  const inMelee = (x: Combatant): Combatant => (x.band === 'melee' ? x : { ...x, band: 'melee' });
  const closed = closes && c.weapons.some((w) => w.melee) ? inMelee(c) : null;
  const by = foes.map((t) =>
    Math.max(best(b, c, t), closed && t.band !== 'far' ? best(b, closed, inMelee(t), true) : 0),
  );
  return Math.max(0, ...by) * c.attacksPerAction;
}

/** How much of that being pinned down would take away, or 0 if it can't be over `least`. */
export function pinCost(b: Battle, t: Combatant, least = 0): number {
  const free = threat(b, t);
  return free <= least ? 0 : free - threat(b, { ...t, pinned: { by: '' } });
}
