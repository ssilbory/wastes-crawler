import type { BattleEvent } from '../game/combat/types.ts';
import { flash, floats, type Float } from './fight-fx.ts';

export interface Cue {
  kind: 'attack' | Float['kind'];
  /** Seconds from the start of this step. */
  delay: number;
}

export interface BattleEffects {
  cues: Map<string, Cue[]>;
  numbers: Map<string, Float[]>;
  signals?: ReadonlyMap<string, string>;
}

/** Both games record the same blows. Older saves and unlogged fights can lack events. */
interface Source {
  events?: readonly BattleEvent[] | null;
  combatants: readonly { id: string; hp: number }[];
}

/** Match only the blows that still have a number after the per-target limit. */
export function battleEffects(
  battle: Source,
  from = 0,
  before: ReadonlyMap<string, number> = new Map(),
): BattleEffects {
  const numbers = floats(battle, from, before);
  const cues = new Map<string, Cue[]>();
  const add = (id: string, cue: Cue) => cues.set(id, [...(cues.get(id) ?? []), cue]);
  const pending = new Map<string, Float[]>();
  for (const [id, list] of numbers) {
    pending.set(
      id,
      list.filter((f) => f.kind !== 'harm' && f.kind !== 'heal'),
    );
  }

  const blows = (battle.events ?? [])
    .slice(from)
    .reverse()
    .flatMap(({ actor, target }) => {
      const number = pending.get(target)?.pop();
      return number ? [{ actor, target, number }] : [];
    })
    .reverse();

  // A long auto-resolve shares the last beat. No timers or playback state in the battle.
  blows.forEach(({ actor, target, number }, i) => {
    const start = Math.min(i, 4) * 180;
    add(actor, { kind: 'attack', delay: start / 1000 });
    number.delay = (start + 90) / 1000;
    add(target, { kind: number.kind, delay: number.delay });
  });
  for (const [id, list] of numbers) {
    for (const f of list) {
      if (f.kind === 'harm' || f.kind === 'heal') {
        f.delay = Math.min(blows.length, 5) * 0.18;
        add(id, { kind: f.kind, delay: f.delay });
      }
    }
  }
  return { numbers, cues };
}

/** A miss before a hit must not trigger the hit's red flash. */
export function flashDelay(list: readonly Float[] | undefined, color: ReturnType<typeof flash>) {
  return list?.find((f) => flash([f]) === color)?.delay ?? 0;
}
