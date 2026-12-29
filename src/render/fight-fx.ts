// What the fight screen shows moving (docs/presentation-plan.md, V3): who acts next this round, and
// the numbers that float up off a slot after a batch of turns. Read-only; the blows come from the
// battle's events (src/game/combat/attack.ts, src/game/cwn/combat/events.ts) and HP change.
import { describe } from '../game/combat/commands.ts';
import { canAct } from '../game/combat/targeting.ts';
import type { Battle, BattleEvent, SideId } from '../game/combat/types.ts';

export interface TurnView {
  id: string;
  label: string;
  side: SideId;
  /** Whose turn it is now. */
  now: boolean;
}

/** The turns left this round, in order, skipping anyone who can no longer act. */
export function turnOrder(b: Battle, actorId: string | null): TurnView[] {
  return b.queue.flatMap((id) => {
    const c = b.combatants.find((x) => x.id === id);
    if (!c || !canAct(c)) return [];
    return [{ id, label: describe(c), side: c.side, now: id === actorId }];
  });
}

export interface Float {
  /** Seconds before the matching blow lands, when the fight times its blows. */
  delay?: number;
  text: string;
  kind: BattleEvent['kind'] | 'harm' | 'heal';
}

/** The most numbers one slot shows from one batch, the latest kept. */
export const MAX_FLOATS = 4;

const TEXT: Record<BattleEvent['kind'], (n: number) => string> = {
  hit: (n) => `-${n}`,
  shock: (n) => `-${n} Shock`,
  miss: () => 'miss',
  turned: () => 'turned',
};

/** Either game's fight: its blows (same shape in src/game/cwn/combat/events.ts) and HP now. */
export interface FxSource {
  events?:
    | readonly (Pick<BattleEvent, 'kind' | 'target' | 'amount'> & {
        /** A Chrome pin that took, which does no harm. */
        pin?: boolean;
      })[]
    | null
    | undefined;
  combatants: readonly { id: string; hp: number }[];
}

/**
 * The numbers to float over each slot after a batch of turns: every blow since `eventsFrom`, any
 * loss of HP the blows don't explain (a spell, a fire), and any net rise in HP (a healing).
 */
export function floats(
  b: FxSource,
  eventsFrom: number,
  hpBefore: ReadonlyMap<string, number>,
): Map<string, Float[]> {
  const out = new Map<string, Float[]>();
  const lost = new Map<string, number>();
  const add = (id: string, f: Float) => out.set(id, [...(out.get(id) ?? []), f]);
  for (const e of (b.events ?? []).slice(eventsFrom)) {
    add(e.target, { text: e.pin ? 'pinned' : TEXT[e.kind](e.amount), kind: e.kind });
    if (e.kind === 'hit' || e.kind === 'shock')
      lost.set(e.target, (lost.get(e.target) ?? 0) + e.amount);
  }
  for (const c of b.combatants) {
    const before = hpBefore.get(c.id);
    if (before === undefined) continue;
    // Blows record the damage rolled, so they explain no more loss than there was HP to lose.
    const explained = Math.min(lost.get(c.id) ?? 0, Math.max(0, before));
    const harm = c.hp - (before - explained);
    if (harm < 0) add(c.id, { text: `${harm}`, kind: 'harm' });
    // A blow can record more than was lost (a ward, a hold on death), so only a net rise heals.
    else if (c.hp > before) add(c.id, { text: `+${c.hp - before}`, kind: 'heal' });
  }
  for (const [id, list] of out) out.set(id, list.slice(-MAX_FLOATS));
  return out;
}

/** How a slot flashes for its numbers: struck by any harm, else healed, else missed. */
export function flash(list: readonly Float[] | undefined): 'struck' | 'healed' | 'missed' | null {
  if (!list || list.length === 0) return null;
  if (list.some((f) => f.kind === 'hit' || f.kind === 'shock' || f.kind === 'harm'))
    return 'struck';
  return list.some((f) => f.kind === 'heal') ? 'healed' : 'missed';
}
