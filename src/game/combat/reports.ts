// Facts for the log, collected while one spell resolves, before other turns and
// overcast fallout. No rolls, timers or animation state in a report.
import { save } from './saves.ts';
import type { Resists } from './high-magic.ts';
import type { Battle, CasterState, Combatant } from './types.ts';

export type OutcomeTag = 'saved' | 'asleep' | 'warded' | 'turned' | 'ward';
export interface Impact {
  id: string;
  hp: number;
  tags: OutcomeTag[];
}
export interface Report {
  source: string;
  title: string;
  impacts: Impact[];
  cost: string[];
}

/** Record the actual pool spent. Held magic temporarily borrows a caster with one slot. */
export function payment(actor: Combatant, pool: CasterState, held?: 'scroll' | 'charge') {
  const { spellsLeft, pointsLeft, effortUsed } = pool;
  const strain = actor.strain?.strain ?? 0;
  return () => {
    if (actor.side !== 'party' || actor.kind !== 'pc') return [];
    if (held) return ['1 ' + held];
    const cost = [];
    const slots = spellsLeft - pool.spellsLeft;
    if (slots > 0) cost.push(slots + (slots === 1 ? ' spell slot' : ' spell slots'));
    const points = pointsLeft - pool.pointsLeft;
    if (points > 0) cost.push(points + (points === 1 ? ' spell point' : ' spell points'));
    if (pool.effortUsed > effortUsed) cost.push(pool.effortUsed - effortUsed + ' Effort');
    const spent = (actor.strain?.strain ?? 0) - strain;
    if (spent > 0) cost.push(spent + ' System Strain');
    return cost;
  };
}

/** The save callback returns the final result after any rerolls. A successful
 * save can coexist with damage. Only report changes that the fight displays. */
export function reportSpell(
  b: Battle,
  actor: Combatant,
  title: string,
  cost: () => string[],
  resist: Resists,
  resolve: (check: Resists, direct: Resists) => void,
) {
  // Some effects make an ordinary save, without the caster's rerolls or modifiers.
  const direct: Resists = (target, type, modifier) => save(b, target, type, modifier).success;
  if (!b.reports) return resolve(resist, direct);
  const before = b.combatants.map((c) => ({
    c,
    hp: c.hp,
    status: c.status,
    ward: c.wardRounds,
    strain: c.strain?.strain ?? 0,
  }));
  const saved = new Set<string>();
  const observe =
    (check: Resists): Resists =>
    (target, type, modifier) => {
      const success = check(target, type, modifier);
      if (success) saved.add(target.id);
      return success;
    };
  resolve(observe(resist), observe(direct));
  const spent = cost();
  const impacts: Impact[] = [];
  for (const { c, hp, status, ward, strain } of before) {
    const added = (c.strain?.strain ?? 0) - strain;
    if (c !== actor && c.side === 'party' && added > 0)
      spent.push(added + ' System Strain to ' + c.name);
    const tags: OutcomeTag[] = [];
    if (saved.has(c.id)) tags.push('saved');
    if (c.status === 'asleep' && status !== 'asleep') tags.push('asleep');
    if (c.wardRounds > ward) tags.push('warded');
    const delta = Math.max(0, c.hp) - Math.max(0, hp);
    if (tags.length || delta) impacts.push({ id: c.id, hp: delta, tags });
  }
  if (impacts.length) b.reports.push({ source: actor.id, title, impacts, cost: spent });
}
